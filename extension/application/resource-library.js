import { ResourceAddress } from "../domain/resource-address.js";
import { randomId } from "../domain/random-id.js";
import { Resource, ResourceTree } from "../domain/resource.js";
import { ResourceGraph } from "../domain/resource-graph.js";
import { resourceKinds } from "../domain/resource-types.js";
import { ResourceMarkdown } from "./resource-markdown.js";
import { CatalogQuery } from "../domain/catalog-query.js";
import { SharedPageDraft } from "./shared-page-draft.js";
import { RootNumbers } from "./root-numbers.js";
import { ApplicationIdentity } from "../domain/application-identity.js";

export class LibraryError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export class ResourceLibrary {
  #repository;
  #allocateRoot;

  constructor(repository, allocateRoot = async (records) => String((await RootNumbers.reserve(records)).first)) {
    this.#repository = repository;
    this.#allocateRoot = allocateRoot;
  }

  #transact(mode, operation) {
    return this.#repository.transact(mode, async (records) => operation(new ResourceGraph(await records.headers()), records));
  }

  #read(operation) { return this.#transact("readonly", operation); }
  #write(operation) { return this.#transact("readwrite", operation); }

  async #commit(graph, records, changes, { removed, clearDraft, latestPage } = {}) {
    const headers = new Map(graph.roots);
    if (removed) headers.delete(removed);
    const writes = [];
    for (const [rootId, input] of changes) {
      const resource = new Resource(input);
      const previous = headers.get(rootId);
      if (previous && previous.header.kind !== resource.kind && latestPage !== rootId) throw new Error("不能修改素材类型");
      const stamp = randomId();
      const row = { rootId, header: resource.header(), stamp, updatedAt: Date.now() };
      writes.push([row, resource.snapshot()]);
      headers.set(rootId, row);
    }
    const saved = new ResourceGraph([...headers.values()]);
    await Promise.all(writes.map(([row, resource]) => records.put(row, resource)));
    if (removed) {
      await records.remove(removed);
      if (await records.setting("latestPage") === removed) await records.setting("latestPage", null);
    }
    if (clearDraft) await records.setting("draft:" + clearDraft, null);
    if (latestPage) await records.setting("latestPage", latestPage);
    return saved;
  }

  #guard(graph, address, stamp) {
    if (!graph.has(address)) throw new LibraryError("RESOURCE_NOT_FOUND", "找不到素材");
    if (graph.rootStamp(address) !== stamp) throw new LibraryError("VERSION_CONFLICT", "素材已变化，请重新打开后编辑");
  }

  async #tree(records, address) { return new ResourceTree(await records.get(address.rootId)); }

  #result(graph, address) { return { ...graph.describe(address), stamp: graph.rootStamp(address) }; }

  publish(input, draftKey) {
    return this.#write(async (graph, records) => {
      const address = new ResourceAddress(await this.#allocateRoot(records));
      const resource = typeof input === "function" ? input(address) : input;
      return this.#result(await this.#commit(graph, records, [[address.rootId, resource]], { clearDraft: draftKey }), address);
    });
  }

  save(value, view, stamp) {
    const address = ResourceAddress.from(value);
    return this.#write(async (graph, records) => {
      this.#guard(graph, address, stamp);
      const tree = await this.#tree(records, address);
      if (tree.find(address).kind === "page-feedback") throw new Error("页面反馈由批注会话生成，请编辑其中的批注");
      tree.edit(address, view);
      return this.#result(await this.#commit(graph, records, [[address.rootId, tree.resource]],
        { clearDraft: "at:" + address.key }), address);
    });
  }

  addComment(value, view, stamp, draftKey) {
    const owner = ResourceAddress.from(value);
    return this.#write(async (graph, records) => {
      this.#guard(graph, owner, stamp);
      if (view.kind !== "annotation") throw new Error("此处只能添加批注");
      const tree = await this.#tree(records, owner);
      const resource = new Resource(view);
      const annotatesOwner = resource.relations.some(({ kind, target }) =>
        kind === "annotates" && ResourceAddress.from(target).key === owner.key);
      if (!annotatesOwner) throw new Error("批注必须指向当前素材");
      const address = tree.attach(owner, resource);
      return this.#result(await this.#commit(graph, records, [[owner.rootId, tree.resource]],
        { clearDraft: draftKey }), address);
    });
  }

  pageDraft(url, appinfo = null) {
    const identity = ApplicationIdentity.from(appinfo);
    return this.#repository.transact("readwrite", async (records) => {
      const draft = await SharedPageDraft.load(records, this.#allocateRoot);
      const view = draft.view(url, identity);
      await draft.store(records);
      return view;
    });
  }

  updatePageDraft(id, version, page) {
    return this.#repository.transact("readwrite", async (records) => {
      const draft = await SharedPageDraft.load(records, this.#allocateRoot);
      draft.update(id, version ?? undefined, page);
      await draft.store(records);
      return draft.view(page.url);
    });
  }

  formatPageDraft(id, version, page) {
    return this.#repository.transact("readwrite", async (records) => {
      const draft = new SharedPageDraft(await records.setting(SharedPageDraft.key));
      draft.update(id, version ?? undefined, page, { advance: false });
      const address = new ResourceAddress(draft.rootId);
      const resources = [];
      const collect = (path, resource) => {
        resources.push({ address: path.snapshot(), ...Resource.view(new Resource(resource)) });
        for (const edge of resource.relations) if (edge.kind === "owns") collect(path.child(edge.localId), edge.resource);
      };
      collect(address, draft.project(address).snapshot());
      await draft.store(records);
      const roots = await records.headers();
      const graph = new ResourceGraph(roots);
      const internal = new Set(resources.map(({ address }) => ResourceAddress.from(address).key));
      const external = new Map();
      for (const resource of resources) {
        const targets = [...ResourceAddress.mentions(resource.data?.body ?? ""),
          ...resource.relations.filter(({ kind }) => kind !== "owns").map(({ target }) => ResourceAddress.from(target))];
        for (const target of targets) if (!internal.has(target.key) && graph.has(target)) external.set(target.key, target);
      }
      for (const target of external.values()) {
        const exported = await this.#export(target, graph, records);
        for (const resource of exported.resources) {
          const key = ResourceAddress.from(resource.address).key;
          if (!internal.has(key)) { internal.add(key); resources.push(resource); }
        }
      }
      return new ResourceMarkdown(address, resources, null).render();
    });
  }

  publishPageDraft(id, version, page) {
    return this.#write(async (graph, records) => {
      const draft = await SharedPageDraft.load(records, this.#allocateRoot);
      draft.update(id, version ?? undefined, page, { advance: false });
      const address = new ResourceAddress(draft.rootId ?? await this.#allocateRoot(records));
      draft.checkPublication(graph.rootStamp(address));
      const resource = draft.project(address);
      const saved = await this.#commit(graph, records, [[address.rootId, resource.snapshot()]], { latestPage: address.rootId });
      draft.markPublished(saved.rootStamp(address));
      await draft.store(records);
      return { ...this.#result(saved, address), draft: draft.view(page.url) };
    });
  }

  submitPageDraft(id, version, page, sharing, review, appinfo = null) {
    return this.#write(async (graph, records) => {
      const identity = ApplicationIdentity.from(appinfo)?.snapshot() ?? null;
      const draft = await SharedPageDraft.load(records, this.#allocateRoot);
      if (review) draft.checkReview(review, page.url);
      draft.update(id, version ?? undefined, page);
      const address = new ResourceAddress(draft.rootId ?? await this.#allocateRoot(records));
      draft.checkPublication(graph.rootStamp(address));
      const snapshot = draft.project(address).snapshot();
      snapshot.data.appinfo = identity;
      const resource = new Resource(snapshot);
      const saved = await this.#commit(graph, records, [[address.rootId, resource.snapshot()]], { latestPage: address.rootId });
      const submission = sharing && { id: randomId(), rootId: address.rootId, stamp: saved.rootStamp(address),
        appinfo: identity,
        react: sharing.react, images: sharing.images };
      if (submission) await records.submission(submission, resource.snapshot());
      const next = new SharedPageDraft({ rootId: await this.#allocateRoot(records) });
      await next.store(records);
      return { ...this.#result(saved, address), draft: next.view(page.url), ...(submission && { submissionId: submission.id }) };
    });
  }

  #withFeedback(value, stamp, mode, operation) {
    const address = ResourceAddress.from(value);
    return this.#transact(mode, async (graph, records) => {
      this.#guard(graph, address, stamp);
      if (!address.isRoot || !["annotation", "page-feedback"].includes(graph.describe(address).kind)) {
        throw new LibraryError("INVALID_RESOURCE", "只能交付已发布的根批注或页面反馈");
      }
      if (!records.delivery) throw new LibraryError("TRANSPORT_UNAVAILABLE", "请连接本机素材库服务后再操作");
      return operation(records, address.rootId);
    });
  }

  previewSubmission(value, stamp, { images, react }) {
    return this.#withFeedback(value, stamp, "readonly", async (records, rootId) =>
      records.previewSubmission({ rootId, stamp, images, react }, await records.get(rootId)));
  }

  submit(value, stamp, { images, react }) {
    return this.#withFeedback(value, stamp, "readwrite", async (records, rootId) => {
      const previous = await records.delivery(rootId, stamp, { images, react });
      if (previous) return previous;
      const resource = await records.get(rootId);
      const appinfo = resource.kind === "page-feedback" ? resource.data.appinfo ?? null : null;
      await records.submission({ id: randomId(), rootId, stamp, images, react, appinfo }, resource);
      return records.delivery(rootId, stamp);
    });
  }

  delivery(value, stamp) {
    return this.#withFeedback(value, stamp, "readonly", (records, rootId) => records.delivery(rootId, stamp));
  }

  agentTaskDecision(value, stamp, decision) {
    return this.#withFeedback(value, stamp, "readwrite", async (records, rootId) => {
      const receipt = await records.delivery(rootId, stamp);
      if (!receipt?.task) throw new LibraryError("RESOURCE_NOT_FOUND", "此版本没有自动处理任务");
      await records.agentTaskDecision(receipt.id, decision);
      return records.delivery(rootId, stamp);
    });
  }

  move(source, destination, stamp, ownerStamp) {
    const address = ResourceAddress.from(source);
    const owner = ResourceAddress.from(destination);
    return this.#write(async (graph, records) => {
      this.#guard(graph, address, stamp);
      this.#guard(graph, owner, ownerStamp);
      if (address.contains(owner)) throw new Error("收纳关系不能成环");
      if (address.parent?.key === owner.key) return this.#result(graph, address);
      const sourceTree = await this.#tree(records, address);
      const destinationTree = address.rootId === owner.rootId ? sourceTree : await this.#tree(records, owner);
      const resource = address.isRoot ? sourceTree.resource : sourceTree.detach(address);
      const moved = destinationTree.attach(owner, resource, address);
      const changes = new Map([[owner.rootId, destinationTree.resource]]);
      if (!address.isRoot) changes.set(address.rootId, sourceTree.resource);
      const saved = await this.#commit(graph, records, changes, { removed: address.isRoot ? address.rootId : undefined });
      return this.#result(saved, moved);
    });
  }

  promote(value, stamp) {
    const address = ResourceAddress.from(value);
    return this.#write(async (graph, records) => {
      this.#guard(graph, address, stamp);
      if (address.isRoot) return this.#result(graph, address);
      const tree = await this.#tree(records, address);
      const promoted = new ResourceAddress(await this.#allocateRoot(records));
      const resource = tree.detach(address);
      const saved = await this.#commit(graph, records, [[address.rootId, tree.resource],
        [promoted.rootId, ResourceTree.rebase(resource, address, promoted)]]);
      return this.#result(saved, promoted);
    });
  }

  remove(value, stamp) {
    const address = ResourceAddress.from(value);
    return this.#write(async (graph, records) => {
      this.#guard(graph, address, stamp);
      if (address.isRoot) {
        await this.#commit(graph, records, [], { removed: address.rootId, clearDraft: "at:" + address.key });
      } else {
        const tree = await this.#tree(records, address);
        tree.detach(address);
        await this.#commit(graph, records, [[address.rootId, tree.resource]], { clearDraft: "at:" + address.key });
      }
    });
  }

  search(criteria) {
    const query = new CatalogQuery(criteria);
    return this.#repository.transact("readonly", async (records) => {
      const tasks = await records.taskSummaries?.();
      return (await records.headers())
        .filter(row => query.matches(row))
        .sort((a, b) => b.updatedAt - a.updatedAt || Number(b.rootId) - Number(a.rootId))
        .map(({ rootId, stamp, updatedAt, header: { kind, title, feedbackSummary, url, appinfo, relations } }) => {
          const task = tasks?.get(`${rootId}:${stamp}`);
          return {
            address: new ResourceAddress(rootId).snapshot(), kind, title, url, stamp, updatedAt,
            ...(feedbackSummary && { feedbackSummary }),
            ...(appinfo && { appinfo }),
            ...(task && { task }),
            hasChildren: relations.some(({ kind }) => kind === "owns"),
          };
        });
    });
  }

  browse(value) {
    const address = ResourceAddress.from(value);
    return this.#repository.transact("readonly", async (records) => {
      const row = await records.header(address.rootId);
      const entry = new ResourceGraph(row ? [row] : [], { summariesOnly: true }).browse(address);
      return entry.state === "available" ? { ...entry, stamp: row.stamp } : entry;
    });
  }

  open(value) {
    const address = ResourceAddress.from(value);
    return this.#read(async (graph, records) => {
      const entry = graph.browse(address);
      if (entry.state === "missing") return entry;
      const tree = await this.#tree(records, address);
      const resource = Resource.view(tree.find(address));
      const repliesAt = ["page-feedback", "annotation"].includes(resource.kind) &&
        await records.feedbackReplies?.(address.rootId, graph.rootStamp(address));
      if (resource.kind === "page-feedback") {
        for (const child of entry.children) {
          if (child.kind !== "annotation") continue;
          const path = ResourceAddress.from(child.address);
          const node = tree.find(path);
          child.body = node.data.body;
          if (node.data.feedbackId) child.feedbackId = node.data.feedbackId;
          if (node.data.priority) child.priority = node.data.priority;
          const targetEdge = node.relations?.find((edge) => edge.kind === "annotates");
          if (targetEdge?.target) {
            const targetNode = tree.find(ResourceAddress.from(targetEdge.target));
            if (targetNode?.kind === "dom-element") {
              if (targetNode.data?.component?.componentPath?.length) {
                child.componentPath = targetNode.data.component.componentPath;
              }
              const css = targetNode.data?.locators?.find(({ strategy }) => strategy === "css")?.value;
              if (css) child.selector = css;
            }
          }
          if (repliesAt) child.replies = repliesAt.get(path.key) ?? [];
        }
      }
      const replies = resource.kind === "annotation" && repliesAt?.get(address.key);
      return { ...entry, stamp: graph.rootStamp(address), resource, ...(replies?.length && { replies }),
        targets: graph.targets(address), annotations: graph.annotations(address) };
    });
  }

  async #export(entry, graph, records) {
    const { found, missing } = graph.closure(entry);
    const trees = new Map();
    const resources = await Promise.all(found.map(async (address) => {
      if (!trees.has(address.rootId)) trees.set(address.rootId, this.#tree(records, address));
      const tree = await trees.get(address.rootId);
      return { address: address.snapshot(), ...Resource.view(tree.find(address)) };
    }));
    return { entry: entry.snapshot(), resources, missing };
  }

  export(value) {
    const address = ResourceAddress.from(value);
    return this.#read((graph, records) => this.#export(address, graph, records));
  }

  format(value, origin = "") {
    const address = ResourceAddress.from(value);
    return this.#read(async (graph, records) => {
      if (!graph.has(address)) throw new LibraryError("RESOURCE_NOT_FOUND", "找不到素材");
      const { resources } = await this.#export(address, graph, records);
      return new ResourceMarkdown(address, resources, origin).render();
    });
  }


  replicaState() {
    return this.#repository.transact("readonly", async (records) => ({
      roots: await Promise.all((await records.headers()).map(async (row) => ({ row, resource: await records.get(row.rootId) }))),
      latestPage: await records.setting("latestPage") ?? null,
    }));
  }

  replicaIdentity() {
    return this.#repository.transact("readonly", (records) => records.setting("replica-identity"));
  }

  reserveRootNumbers(replicaId) {
    return this.#repository.transact("readwrite", async (records) => {
      const range = await RootNumbers.reserve(records, 64);
      const key = `replica-ranges:${replicaId}`;
      await records.setting(key, [...(await records.setting(key) ?? []), range]);
      return range;
    });
  }

  applyReplicaChange({ replicaId, roots, latestPage, submission }) {
    return this.#write(async (graph, records) => {
      const ranges = await records.setting(`replica-ranges:${replicaId}`) ?? [];
      const headers = new Map(graph.roots);
      const writes = new Map();
      for (const { rootId, base, stamp, resource: input } of roots) {
        if (writes.has(rootId)) throw new LibraryError("BAD_REQUEST", "同步操作包含重复的素材");
        const existing = graph.roots.get(rootId);
        const resource = input && new Resource(input);
        if (existing?.stamp !== base) {
          throw new LibraryError("VERSION_CONFLICT", `服务器素材已变更：${rootId}。本地版本已保留。`);
        }
        if (resource) {
          if (stamp === base || await records.delivery?.(rootId, stamp)) {
            throw new LibraryError("VERSION_CONFLICT", "同步不能复用已有的素材版本");
          }
          if (!existing) {
            const number = Number(rootId);
            const allocated = RootNumbers.ownsOffline(replicaId, number) || ranges.some(({ first, last }) => number >= first && number <= last);
            if (!allocated || await records.setting(`issued-root:${rootId}`)) {
              throw new LibraryError("BAD_REQUEST", "根素材编号不在此副本的可用号段内");
            }
            await records.setting(`issued-root:${rootId}`, true);
          }
          const row = { rootId, stamp, header: resource.header(), updatedAt: Date.now() };
          headers.set(rootId, row);
          writes.set(rootId, { row, resource: resource.snapshot() });
        } else {
          headers.delete(rootId);
          writes.set(rootId, null);
        }
      }
      new ResourceGraph([...headers.values()]);
      if (latestPage && !headers.has(latestPage)) throw new LibraryError("BAD_REQUEST", "最近反馈不在同步后的素材库中");
      for (const [rootId, write] of writes) {
        if (write) await records.put(write.row, write.resource);
        else await records.remove(rootId);
      }
      if (latestPage) await records.setting("latestPage", latestPage);
      else if (!headers.has(await records.setting("latestPage"))) await records.setting("latestPage", null);
      if (submission) {
        const write = writes.get(submission.rootId);
        if (submission.rootId !== latestPage || write?.row.stamp !== submission.stamp) {
          throw new LibraryError("BAD_REQUEST", "提交必须绑定本次同步发布的版本");
        }
        await records.submission(submission, write.resource);
      }
    });
  }

  latestPage() {
    return this.#read(async (graph, records) => {
      const rootId = await records.setting("latestPage");
      return rootId ? this.#export(new ResourceAddress(rootId), graph, records) : null;
    });
  }

  draft(key, ...values) {
    if (typeof key !== "string" || !key.length) throw new Error("无效的草稿标识");
    return this.#repository.transact(values.length ? "readwrite" : "readonly", (records) =>
      records.setting("draft:" + key, ...values));
  }

  get kinds() { return resourceKinds; }
}
