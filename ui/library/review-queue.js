import { ResourceAddress } from "../../extension/domain/resource-address.js";

// Marks belong to published roots and apply to exactly one saved version.
export class ReviewQueue {
  #marks;

  constructor(entries = []) {
    this.#marks = new Map(entries);
  }

  static accepts(row) {
    const kind = row.resource?.kind ?? row.kind;
    return (kind === "page-feedback" || kind === "annotation") && row.address?.localPath.length === 0;
  }

  done(row) {
    return ReviewQueue.accepts(row) && Boolean(row.stamp) && this.#marks.get(row.address.rootId) === row.stamp;
  }

  toggle(row) {
    if (!ReviewQueue.accepts(row) || !row.stamp) return this;
    const next = new ReviewQueue(this.#marks);
    if (this.done(row)) next.#marks.delete(row.address.rootId);
    else next.#marks.set(row.address.rootId, row.stamp);
    return next;
  }

  toJSON() { return [...this.#marks]; }

  #matches(row, filter) {
    return filter === "all" || (ReviewQueue.accepts(row) && this.done(row) === (filter === "done"));
  }

  rows(entries, filter) {
    return entries.filter(row => this.#matches(row, filter));
  }

  // Keep the original order as the cursor even after a mark removes its row.
  // If a search removes the cursor entirely, start at the first result.
  context(entries, filter, selectionKey) {
    const selected = ResourceAddress.parse(selectionKey);
    const index = entries.findIndex(row => ResourceAddress.from(row.address).contains(selected));
    if (index >= 0 && this.#matches(entries[index], filter)) return null;
    for (let offset = 1; offset <= entries.length; offset++) {
      const next = entries[(index + offset) % entries.length];
      if (this.#matches(next, filter)) return { next, empty: false };
    }
    return { next: undefined, empty: true };
  }
}
