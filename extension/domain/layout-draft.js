import { LAYOUT_COMPONENT_KINDS, LAYOUT_CONTAINER_KINDS } from "./layout-components.js";
const modes = new Set(["page", "wireframe"]);

export class LayoutDraft {
  #items = new Map();
  #sequence = 0;
  #mode;

  constructor({ mode = "page", items = [], sequence = 0 } = {}) {
    if (!modes.has(mode) || !Array.isArray(items) || items.length > 100 || !Number.isSafeInteger(sequence) || sequence < 0) {
      throw new Error("布局草稿无效");
    }
    this.#mode = mode;
    this.#sequence = sequence;
    for (const item of items) {
      const { id, kind, parent, rect, text, comment = "", target } = item;
      if (!Number.isSafeInteger(id) || id < 1 || id > sequence || this.#items.has(id) ||
          !(LAYOUT_COMPONENT_KINDS.has(kind) || (kind === "element" && target?.kind === "dom-element")) ||
          !(parent === null || Number.isSafeInteger(parent)) || typeof text !== "string" || text.length > 2000 ||
          typeof comment !== "string" || comment.length > 2000 ||
          !rect || ![rect.x, rect.y, rect.width, rect.height].every((n) => Number.isFinite(n) && Math.abs(n) <= 100000) ||
          rect.width < 1 || rect.height < 1) throw new Error("布局区块无效");
      this.#items.set(id, structuredClone({ id, kind, parent, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, text, comment,
        ...(kind === "element" && { target }) }));
    }
    for (const item of this.#items.values()) this.#checkParent(item.id, item.parent);
  }

  #checkParent(id, parent) {
    const seen = new Set([id]);
    while (parent !== null) {
      const item = this.#items.get(parent);
      if (!item || !LAYOUT_CONTAINER_KINDS.has(item.kind) || seen.has(parent)) throw new Error("布局容器无效或形成循环");
      seen.add(parent);
      parent = item.parent;
    }
  }

  #change(id, write) {
    const state = this.snapshot();
    const item = state.items.find((entry) => entry.id === id);
    if (!item) throw new Error("找不到布局区块");
    write(item, state.items);
    return new LayoutDraft(state);
  }

  snapshot() { return { mode: this.#mode, sequence: this.#sequence, items: structuredClone([...this.#items.values()]) }; }
  switchMode(mode) { return new LayoutDraft({ ...this.snapshot(), mode }); }

  add({ kind, parent = null, rect, text = "", target }) {
    const state = this.snapshot();
    state.items.push({ id: ++state.sequence, kind, parent, rect, text, ...(target && { target }) });
    return new LayoutDraft(state);
  }

  edit(id, { rect, text, comment }) {
    return this.#change(id, (item) => {
      if (rect !== undefined) item.rect = rect;
      if (text !== undefined) item.text = text;
      if (comment !== undefined) item.comment = comment;
    });
  }

  bounds(id) {
    const item = this.#items.get(id);
    if (!item) throw new Error("找不到布局区块");
    const bounds = { ...item.rect };
    for (let parent = this.#items.get(item.parent); parent; parent = this.#items.get(parent.parent)) {
      bounds.x += parent.rect.x;
      bounds.y += parent.rect.y;
    }
    return bounds;
  }

  reparent(id, parent, before = null) {
    this.#checkParent(id, parent);
    const global = this.bounds(id);
    const origin = parent === null ? { x: 0, y: 0 } : this.bounds(parent);
    return this.#change(id, (item, items) => {
      item.parent = parent;
      item.rect = { ...global, x: global.x - origin.x, y: global.y - origin.y };
      if (before === null) return;
      if (before === "end") {
        items.splice(items.indexOf(item), 1);
        items.push(item);
        return;
      }
      const preceding = items.find((entry) => entry.id === before);
      if (!preceding || preceding.parent !== parent || preceding === item) throw new Error("排序位置不在目标容器中");
      items.splice(items.indexOf(item), 1);
      items.splice(items.indexOf(preceding), 0, item);
    });
  }

  remove(id) {
    const state = this.snapshot();
    const removed = new Set([id]);
    for (const item of state.items) {
      for (let ancestor = item; ancestor; ancestor = this.#items.get(ancestor.parent)) {
        if (ancestor.id === id) { removed.add(item.id); break; }
      }
    }
    return new LayoutDraft({ ...state, items: state.items.filter((item) => !removed.has(item.id)) });
  }
}
