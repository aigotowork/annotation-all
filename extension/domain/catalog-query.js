/** Search is root-scoped. A displayed address identifies its owning root. */
export class CatalogQuery {
  constructor({ text = "", kind = "" } = {}) {
    this.kind = kind;
    this.text = String(text).trim().toLowerCase();
    this.number = /^#([1-9]\d{2,})(?:\.[1-9]\d*)*$/.exec(this.text)?.[1];
  }

  matches({ rootId, header }) {
    if (this.kind && this.kind !== header.kind) return false;
    if (this.number) return this.number === rootId;
    return !this.text || [header.title, header.url, rootId].some(value => value?.toLowerCase().includes(this.text));
  }
}
