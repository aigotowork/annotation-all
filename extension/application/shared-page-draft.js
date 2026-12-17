import { LibraryCallError } from "./library-contract.js";
import { randomId } from "../domain/random-id.js";
import { PageResources } from "./page-resources.js";
import { ResourceAddress } from "../domain/resource-address.js";
import { ApplicationIdentity } from "../domain/application-identity.js";

export class SharedPageDraft {
  static key = "shared-page-draft";
  #publishedStamp;
  #pages;
  #slots;

  static materialSummary({ id, kind, name, observed, component, note, target, imageReview }) {
    return { id, kind, name, observed, component, note, target,
      comments: [imageReview?.description, ...(imageReview?.marks ?? []).filter(({ tool }) => tool === "pin")
        .map(({ resourceId, comment }) => ({ id: resourceId, body: comment }))].filter((note) => note?.body?.trim()) };
  }

  static async load(records, allocateRoot) {
    const existing = await records.setting(this.key);
    const draft = new this(existing ?? {});
    if (!draft.rootId) draft.rootId = await allocateRoot(records);
    draft.project(new ResourceAddress(draft.rootId), true);
    await draft.store(records);
    return draft;
  }

  constructor({ id = randomId(), rootId, pages = [], publishedStamp, slots = [] } = {}) {
    this.id = id;
    this.rootId = rootId;
    this.#pages = new Map(pages.map((page) => [page.url, page]));
    this.#publishedStamp = publishedStamp;
    this.#slots = slots;
  }

  view(url, identity = null) {
    const page = this.#pages.get(url);
    if (!page) this.#pages.set(url, { url, title: "", viewport: {}, annotations: [], screenshots: [], appinfo: identity?.snapshot() ?? null });
    const projection = this.rootId && this.project(new ResourceAddress(this.rootId), true);
    return { id: this.id, rootId: this.rootId, addresses: projection?.addresses ?? {}, page: this.#pages.get(url), appinfo: this.#pages.get(url)?.appinfo ?? null,
      pages: [...this.#pages.values()].filter((page) => SharedPageDraft.hasContent(page) || page.composer).map((page) => ({
        url: page.url, title: page.title, appinfo: page.appinfo ?? null, version: page.version,
        annotations: page.annotations.map(({ id, comment, label, resources }) => ({ id, comment, label,
          resources: resources.map(SharedPageDraft.materialSummary) })),
        screenshots: page.screenshots.map(SharedPageDraft.materialSummary),
        composer: page.composer?.meaningful ? { id: page.composer.note.id, comment: page.composer.note.comment,
          resources: page.composer.note.resources.map(SharedPageDraft.materialSummary) } : null,
        strokes: page.strokes?.length ?? 0, blocks: page.layout?.items.length ?? 0,
        pending: Boolean(page.composer && !page.composer.meaningful),
      })), hasContents: [...this.#pages.values()].some(SharedPageDraft.hasContent) };
  }

  static hasContent(page) {
    return Boolean(page.annotations.length || page.screenshots.length || page.strokes?.length || page.layout?.items.length || page.composer?.meaningful);
  }

  update(id, version, page, { advance = true } = {}) {
    const previous = this.#pages.get(page.url);
    if (id !== this.id || version !== previous?.version) {
      throw new LibraryCallError("VERSION_CONFLICT", "草稿已在另一个页面更新，请重新打开批注工作区");
    }
    this.#pages.set(page.url, { ...page, version: advance ? randomId() : version });
    this.project(new ResourceAddress(this.rootId), true);
  }

  checkPublication(stamp) {
    if (stamp !== this.#publishedStamp) throw new LibraryCallError("VERSION_CONFLICT", "已发布的反馈在素材库中发生了变化");
  }

  markPublished(stamp) {
    this.#publishedStamp = stamp;
  }

  checkReview(pages, currentUrl) {
    const current = this.view("").pages.filter(({ url }) => url !== currentUrl).map(({ url, version }) => [url, version]);
    if (JSON.stringify(pages.filter(([url]) => url !== currentUrl)) !== JSON.stringify(current)) {
      throw new LibraryCallError("VERSION_CONFLICT", "其他页面的草稿已变化，请重新查看全部页面后提交");
    }
  }

  store(records) {
    return records.setting(SharedPageDraft.key, { id: this.id, rootId: this.rootId, pages: [...this.#pages.values()],
      publishedStamp: this.#publishedStamp, slots: this.#slots });
  }

  project(address, reserving = false) {
    const pages = [...this.#pages.values()].filter((page) => reserving || SharedPageDraft.hasContent(page)).map(({ annotations, composer, ...page }) => {
      if (composer && (reserving || composer.meaningful)) {
        const notes = new Map(annotations.map((note) => [note.id, note]));
        notes.set(composer.note.id, composer.note);
        annotations = [...notes.values()];
      }
      return { ...page, appinfo: ApplicationIdentity.from(page.appinfo)?.snapshot() ?? null, annotations };
    });
    if (!pages.length) {
      if (!reserving) throw new LibraryCallError("BAD_REQUEST", "没有可提交的反馈");
      return null;
    }
    const project = (data) => {
      const projection = new PageResources({ ...data, id: address.rootId, grouped: true }, this.#slots);
      this.#slots = projection.slots;
      return projection;
    };
    if (pages.length === 1) return project(pages[0]);
    return project({ ...pages[0], appinfo: null,
      pages: pages.map(({ title, url, viewport, strokes, layout, appinfo }) => ({ title: title.slice(0, 120), url, viewport, appinfo: ApplicationIdentity.from(appinfo)?.snapshot() ?? null, strokes, ...(layout?.items.length && { layout }) })),
      annotations: pages.flatMap(({ annotations }, pageIndex) => annotations.map((note) => ({ ...note, pageIndex }))),
      screenshots: pages.flatMap(({ screenshots }, pageIndex) => screenshots.map((screenshot) => ({ ...screenshot, pageIndex }))),
    });
  }
}
