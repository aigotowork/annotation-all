import { ResourceAddress, resourceId } from "./resource-address.js";
import { resourceTypes, validateAnchor } from "./resource-types.js";
import { applyEvidence } from "./annotation-evidence.js";

/**
 * @typedef {{rootId: string, localPath: readonly string[]}} AddressInput
 * @typedef {{type: 'image-point', x: number, y: number} |
 *   {type: 'image-rect', x: number, y: number, width: number, height: number} |
 *   {type: 'file-lines', start: number, end: number}} AnchorInput
 * @typedef {{kind: 'owns', localId: string, resource: ResourceInput} |
 *   {kind: 'references', target: AddressInput} |
 *   {kind: 'annotates', target: AddressInput, anchor?: AnchorInput}} RelationInput
 * @typedef {{localId: string} | {kind: 'image' | 'file', data: {
 *   name?: string, mimeType: string, content: string, byteLength?: number}}} EvidenceInput
 * @typedef {object} ResourceInput
 * @property {string} kind
 * @property {Record<string, unknown>} data
 * @property {RelationInput[]} [relations]
 * @property {number} [lastChild] Highest allocated child number, including removed children.
 * @property {EvidenceInput[]} [evidence] Ordered annotation edit, consumed into owns edges.
 */
export class Resource {
  /**
   * @param {ResourceInput} input
   * @param {Set<ResourceInput>} [ancestors]
   */
  constructor({ kind, data, relations = [], lastChild, evidence }, ancestors = new Set()) {
    if (typeof kind !== "string" || !Object.hasOwn(resourceTypes, kind) || !data || typeof data !== "object" || Array.isArray(data) ||
        !Array.isArray(relations)) throw new Error("无效的素材结构");
    if (data.title !== undefined && (typeof data.title !== "string" || data.title.length > 120)) throw new Error("标题无效");
    if (data.url !== undefined && typeof data.url !== "string") throw new Error("素材来源地址无效");
    resourceTypes[kind].validate(data);
    this.kind = kind;
    this.data = structuredClone(data);
    const children = new Set();
    this.relations = Array.from(relations, (edge) => {
      const { kind: relation, localId, resource, target, anchor } = edge;
      if (anchor !== undefined && relation !== "annotates") throw new Error("只有批注关系可以带定位");
      if (relation === "owns") {
        resourceId(localId);
        if (children.has(localId)) throw new Error("重复的同级素材 ID");
        if (!resource || ancestors.has(resource)) throw new Error("收纳必须是完整无环的树");
        children.add(localId);
        ancestors.add(resource);
        const child = new Resource(resource, ancestors);
        ancestors.delete(resource);
        return { kind: relation, localId, resource: child };
      }
      return Resource.link(kind, relation, target, anchor);
    });
    const used = Math.max(0, ...Array.from(children, Number));
    this.lastChild = lastChild ?? used;
    if (!Number.isSafeInteger(this.lastChild) || this.lastChild < used) throw new Error("无效的子素材序列");
    if (evidence !== undefined) {
      const next = applyEvidence(this, evidence);
      for (const edge of next.relations) {
        if (edge.kind === "owns" && !(edge.resource instanceof Resource)) edge.resource = new Resource(edge.resource);
      }
      Object.assign(this, next);
    }
  }

  static link(sourceKind, kind, target, anchor) {
    if (kind !== "references" && kind !== "annotates") throw new Error("无效的素材关系");
    if (kind === "annotates" && sourceKind !== "annotation") throw new Error("批注关系必须从评论发出");
    return { kind, target: ResourceAddress.from(target).snapshot(),
      ...(anchor !== undefined && { anchor: validateAnchor(anchor) }) };
  }

  snapshot() { return structuredClone(this); }

  static format({ kind, data }) { return resourceTypes[kind].format(data); }

  static view({ kind, data, relations }) {
    return { kind, data, relations: relations.map(({ resource, ...edge }) => edge) };
  }

  header() {
    const url = this.data.page?.url ?? this.data.url;
    const appinfo = this.data.appinfo ?? null;
    const type = resourceTypes[this.kind];
    const firstFeedback = this.kind === "page-feedback" && this.relations
      .find(({ kind, resource }) => kind === "owns" && resource.kind === "annotation")?.resource.data.body;
    const heading = this.data.title?.trim() || (typeof firstFeedback === "string" && firstFeedback.trim()) || type.summary(this.data);
    const mentions = this.kind === "annotation" ? ResourceAddress.mentions(this.data.body).map((address) => address.snapshot()) : [];
    return { kind: this.kind, title: heading?.trim().split("\n")[0].slice(0, 100) || type.label,
      ...(typeof firstFeedback === "string" && firstFeedback.trim() && { feedbackSummary: firstFeedback.trim().split("\n")[0].slice(0, 120) }),
      ...(mentions.length && { mentions }),
      ...(appinfo && { appinfo }),
      ...(url && { url }), relations: this.relations.map(({ resource, ...edge }) =>
        resource ? { ...edge, resource: resource.header() } : edge) };
  }
}

// Structural operations work on a root snapshot loaded for one transaction.
export class ResourceTree {
  constructor(resource) { this.resource = resource; }

  find({ localPath }) {
    let resource = this.resource;
    for (const id of localPath) {
      resource = resource?.relations.find((edge) => edge.kind === "owns" && edge.localId === id)?.resource;
      if (!resource) break;
    }
    return resource;
  }

  edit(address, view) {
    const current = this.find(address);
    if (view.kind !== current.kind) throw new Error("不能修改素材类型");
    if (view.data.feedbackId !== current.data.feedbackId) throw new Error("不能修改反馈标识");
    const children = new Map(current.relations.filter(({ kind }) => kind === "owns").map((edge) => [edge.localId, edge.resource]));
    const relations = view.relations.map((edge) => {
      if (edge.kind !== "owns") return edge;
      const resource = children.get(edge.localId);
      if (!resource) throw new Error("请使用收纳操作改变素材的归属");
      children.delete(edge.localId);
      return { ...edge, resource };
    });
    if (children.size) throw new Error("请使用收纳操作改变素材的归属");
    const next = view.evidence === undefined ? { relations } : applyEvidence({ ...current, relations }, view.evidence);
    Object.assign(current, next, { data: view.data });
  }

  attach(owner, resource, source) {
    const parent = this.find(owner);
    const address = owner.child(String(parent.lastChild + 1));
    parent.lastChild++;
    parent.relations.push({ kind: "owns", localId: address.localPath.at(-1),
      resource: source ? ResourceTree.rebase(resource, source, address) : resource });
    return address;
  }

  static rebase(resource, source, destination) {
    const addressFor = (address) => source.contains(address) ? new ResourceAddress(destination.rootId,
      [...destination.localPath, ...address.localPath.slice(source.localPath.length)]) : address;
    function rewrite(value, key) {
      if (key === "body" && typeof value === "string") return ResourceAddress.mapMentions(value, (address) => addressFor(address).mention);
      if (Array.isArray(value)) return value.map((item) => rewrite(item));
      if (!value || typeof value !== "object") return value;
      if (typeof value.rootId === "string" && Array.isArray(value.localPath)) return addressFor(ResourceAddress.from(value)).snapshot();
      return Object.fromEntries(Object.entries(value).map(([name, field]) => [name, rewrite(field, name)]));
    }
    return rewrite(resource);
  }

  detach(address) {
    const parent = this.find(address.parent);
    const index = parent.relations.findIndex(({ kind, localId }) => kind === "owns" && localId === address.localPath.at(-1));
    const { resource } = parent.relations[index];
    parent.relations.splice(index, 1);
    return resource;
  }
}
