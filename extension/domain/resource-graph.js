import { ResourceAddress } from "./resource-address.js";
import { resourceTypes } from "./resource-types.js";

export class ResourceGraph {
  nodes = new Map();
  incoming = new Map();

  constructor(roots, { summariesOnly = false } = {}) {
    this.roots = new Map(roots.map((root) => [root.rootId, root]));
    const rootFeedback = new Map();
    for (const { rootId, header } of this.roots.values()) {
      if (header.kind === "page-feedback") {
        const firstAnnotation = header.relations.find(({ kind, resource }) => kind === "owns" && resource.kind === "annotation")?.resource;
        if (firstAnnotation?.summary) rootFeedback.set(rootId, firstAnnotation.summary);
      }
      const pending = [[new ResourceAddress(rootId), header]];
      while (pending.length) {
        const [address, { relations, mentions = [], ...summary }] = pending.pop();
        const outgoing = relations.map(({ resource, ...edge }) => {
          if (edge.kind === "owns") pending.push([address.child(edge.localId), resource]);
          return edge;
        });
        const linked = new Set(outgoing.map((edge) => this.targetOf(address, edge).key));
        for (const target of mentions) {
          if (!linked.has(ResourceAddress.from(target).key)) outgoing.push({ kind: "references", target });
        }
        this.nodes.set(address.key, { address, summary, outgoing });
      }
    }
    for (const [rootId, feedbackSummary] of rootFeedback) {
      const root = this.nodes.get(rootId);
      if (root) root.summary = { ...root.summary, feedbackSummary };
    }
    if (summariesOnly) return;
    for (const node of this.nodes.values()) {
      for (const { kind, target, anchor } of node.outgoing) {
        if (kind !== "annotates") continue;
        const key = ResourceAddress.from(target).key;
        const destination = this.nodes.get(key);
        if (anchor && destination && !resourceTypes[destination.summary.kind].anchors.includes(anchor.type)) {
          throw new Error("该素材类型不支持此定位");
        }
        if (!this.incoming.has(key)) this.incoming.set(key, new Map());
        this.incoming.get(key).set(node.address.key, node.address);
      }
    }
  }

  has(address) { return this.nodes.has(address.key); }

  require(address) {
    if (!this.has(address)) throw new Error("找不到素材");
  }

  rootStamp(address) { return this.roots.get(address.rootId)?.stamp; }

  describe(address) {
    const node = this.nodes.get(address.key);
    if (!node) return null;
    const root = this.roots.get(address.rootId);
    return { ...node.summary, address: address.snapshot(),
      ...(address.isRoot && { updatedAt: root.updatedAt }),
      hasChildren: node.outgoing.some(({ kind }) => kind === "owns") };
  }

  targetOf(address, edge) {
    return edge.kind === "owns" ? address.child(edge.localId) : ResourceAddress.from(edge.target);
  }

  browse(address) {
    if (!this.has(address)) return { state: "missing", address: address.snapshot() };
    const children = this.nodes.get(address.key).outgoing.filter(({ kind }) => kind === "owns");
    return { state: "available", ...this.describe(address), parent: address.parent?.snapshot() ?? null,
      children: children.map((edge) => this.describe(this.targetOf(address, edge))) };
  }

  targets(address) {
    return Object.fromEntries(this.nodes.get(address.key).outgoing.map((edge) => {
      const target = this.targetOf(address, edge);
      return [target.key, this.describe(target)];
    }));
  }

  annotations(address) {
    return Array.from(this.incoming.get(address.key)?.values() ?? [], (source) => this.describe(source));
  }

  closure(entry) {
    const visited = new Set();
    const found = [];
    const missing = [];
    const pending = [entry];
    while (pending.length) {
      const address = pending.pop();
      if (visited.has(address.key)) continue;
      visited.add(address.key);
      const node = this.nodes.get(address.key);
      if (!node) { missing.push(address.snapshot()); continue; }
      found.push(address);
      for (const edge of [...node.outgoing].reverse()) pending.push(this.targetOf(address, edge));
    }
    return { found, missing };
  }
}
