export function resourceId(value) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error("无效的素材 ID");
  return value;
}

export class ResourceAddress {
  constructor(rootId, localPath = []) {
    this.rootId = resourceId(rootId);
    if (Number(rootId) < 100) throw new Error("无效的根素材 ID");
    if (!Array.isArray(localPath)) throw new Error("无效的素材路径");
    this.localPath = Object.freeze(Array.from(localPath, resourceId));
    Object.freeze(this);
  }

  static from(value) {
    if (!Array.isArray(value?.localPath)) throw new Error("无效的素材路径");
    return new ResourceAddress(value.rootId, value.localPath);
  }

  static parse(key) {
    const [rootId, ...localPath] = key.split(".");
    return new ResourceAddress(rootId, localPath);
  }

  static mapMentions(body, map) {
    return body.replace(/\[([1-9]\d{2,}(?:\.[1-9]\d*)*)\](?!\()/g, (token, id) => {
      let address;
      try { address = this.parse(id); } catch { return token; }
      return map(address) ?? token;
    });
  }

  static mentions(body) {
    const addresses = new Map();
    this.mapMentions(body, (address) => { addresses.set(address.key, address); });
    return [...addresses.values()];
  }

  get key() { return [this.rootId, ...this.localPath].join("."); }
  get mention() { return `[${this.key}]`; }
  get isRoot() { return this.localPath.length === 0; }
  get parent() { return this.isRoot ? null : new ResourceAddress(this.rootId, this.localPath.slice(0, -1)); }
  child(localId) { return new ResourceAddress(this.rootId, [...this.localPath, localId]); }
  contains(other) { return other.key === this.key || other.key.startsWith(this.key + "."); }
  snapshot() { return { rootId: this.rootId, localPath: [...this.localPath] }; }
}
