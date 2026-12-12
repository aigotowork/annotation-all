import { ResourceAddress } from "../../extension/domain/resource-address.js";
import { Attachment } from "../../extension/domain/attachment.js";
import { isEvidence } from "../../extension/domain/annotation-evidence.js";
import { readAttachment } from "./evidence.js";

const addressKey = address => ResourceAddress.from(address).key;

export class LibraryWorkspace {
  #draftWrites = Promise.resolve();

  constructor(connection, cache) {
    this.connection = connection;
    this.library = connection.library;
    this.cache = cache;
  }

  async edit({ address, owner, kind = "annotation", ignoreDraft = false }) {
    await this.#draftWrites.catch(() => {});
    const subject = address ?? owner;
    const draftKey = address ? `at:${addressKey(address)}` : owner ? `comment:${addressKey(owner)}` : `new:${kind}`;
    const [observation, draft] = await Promise.all([
      subject && this.library.resource(subject).open(), ignoreDraft ? null : this.library.draft(draftKey).load(),
    ]);
    if (observation?.state === "missing") return { missing: subject, draftKey, resource: draft?.resource, hasDraft: Boolean(draft) };

    const snapshot = address ? observation.snapshot : null;
    const resource = draft?.resource ?? snapshot?.resource ?? { kind,
      data: kind === "annotation" ? { title: "", body: "" } : { name: "", source: "" },
      relations: owner ? [{ kind: "annotates", target: owner }] : [],
    };
    const targets = { ...snapshot?.targets };
    const savedEvidence = [];
    if (snapshot?.resource.kind === "annotation") {
      const children = snapshot.children.filter(child => Attachment.supports(child.kind));
      const opened = await Promise.all(children.map(child => this.library.resource(child.address).open()));
      for (const { snapshot: child } of opened) {
        if (child?.stamp !== snapshot.stamp) throw new Error("附件已变化，请重新打开批注");
        if (!isEvidence(child.resource)) continue;
        const { name, mimeType, content } = child.resource.data;
        savedEvidence.push({ localId: child.address.localPath.at(-1), kind: child.kind,
          data: { name: name || child.title, mimeType, content }, linked: Boolean(child.resource.relations.length) });
      }
    }
    if (owner) targets[addressKey(owner)] = observation.snapshot;
    const unresolved = new Map(resource.relations.filter((edge) => edge.kind !== "owns")
      .map(({ target }) => [addressKey(target), target]).filter(([key]) => !Object.hasOwn(targets, key)));
    await Promise.all([...unresolved].map(async ([key, target]) => {
      const entry = await this.cache.fetchQuery({ queryKey: ["catalog", "target", key],
        queryFn: () => this.library.resource(target).browse() });
      targets[key] = entry.state === "missing" ? null : entry;
    }));
    return { address, owner, observation, snapshot, resource, targets, savedEvidence, draftKey, hasDraft: Boolean(draft),
      stale: Boolean(draft && draft.stamp !== observation?.snapshot.stamp), previousDraft: draft?.previousDraft };
  }

  persist(editor) {
    const draft = { resource: editor.resource, stamp: editor.observation?.snapshot.stamp,
      ...(editor.previousDraft && { previousDraft: editor.previousDraft }) };
    const payload = structuredClone(draft);
    this.#draftWrites = this.#draftWrites.catch(() => {}).then(() => this.library.draft(editor.draftKey).save(payload));
    return this.#draftWrites;
  }

  async discard(editor) {
    await this.#draftWrites.catch(() => {});
    await this.library.draft(editor.draftKey).save(null);
  }

  async save(editor) {
    const { address, owner, observation, resource, draftKey } = editor;
    if (editor.hasDraft) await this.#draftWrites;
    if (address) return observation.save(resource);
    if (owner) return observation.addComment(resource, draftKey);
    return this.library.publish(resource, draftKey);
  }

  async reconcile(editor) {
    const latest = await this.edit({ address: editor.address, owner: editor.owner, kind: editor.resource.kind, ignoreDraft: true });
    return { ...latest, resource: editor.resource, previousDraft: editor.resource, hasDraft: editor.hasDraft, stale: true };
  }

  async continueFromLatest(editor) {
    const resource = editor.snapshot?.resource ?? { kind: editor.resource.kind,
      data: { title: "", body: "" }, relations: [{ kind: "annotates", target: editor.owner }] };
    const next = { ...editor, resource, stale: false, hasDraft: true, previousDraft: editor.resource };
    await this.persist(next);
    return next;
  }

  async move(editor, destination) {
    const target = await this.library.resource(destination).open();
    if (target.state === "missing") throw new Error("目标素材已不存在");
    return editor.observation.moveTo(target);
  }

  refreshCatalog() { return this.cache.invalidateQueries({ queryKey: ["catalog"] }); }

  format(address) {
    if (typeof this.connection.format === "function") {
      return this.connection.format(address);
    }
    return this.library.resource(address).format();
  }

  async import(file) {
    if (file.size > 6 * 1024 * 1024) throw new Error("素材文件最多 6 MiB");
    return this.library.publish(await readAttachment(file));
  }
}

export function locationAddress() {
  return location.hash ? ResourceAddress.parse(location.hash.slice(1)).snapshot() : undefined;
}
