import { LayoutDraft } from "../extension/domain/layout-draft.js";
import { LAYOUT_CONTAINER_KINDS } from "../extension/domain/layout-components.js";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { LayoutOverlay, layoutOverlayCss } from "./overlay/layout/layout-overlay";
import { LayoutDraftAdapter } from "./overlay/layout/layout-adapter";

const { DocumentObject } = globalThis.AnnotationDocumentObjects;

class LayoutCanvas extends DocumentObject {
  #draft = new LayoutDraft();
  #selected = null;
  #scope = null;
  #change;
  #active;
  #capture;

  constructor({ change, active, capture }) {
    super();
    this.#change = change;
    this.#active = active;
    this.#capture = capture;
  }

  get state() { return { ...this.#draft.snapshot(), selected: this.#selected, scope: this.#scope }; }
  #assertActive() { if (!this.#active()) throw new Error("请先打开布局编辑"); }
  #commit(draft) { this.#draft = draft; this.#change(true); return this.state; }

  select(id) {
    this.#assertActive();
    if (id !== null) this.#draft.bounds(id);
    this.#selected = id;
    this.#change(false);
  }

  enter(id) {
    this.#assertActive();
    if (id !== null && !this.state.items.some((item) => item.id === id && LAYOUT_CONTAINER_KINDS.has(item.kind))) {
      throw new Error("请选择布局容器");
    }
    this.#scope = this.#selected = id;
    this.#change(false);
  }

  mode(mode) { this.#assertActive(); return this.#commit(this.#draft.switchMode(mode)); }

  place(kind, rect, text) {
    this.#assertActive();
    const draft = this.#draft.add({ kind, parent: this.#scope, rect, text });
    this.#selected = draft.snapshot().sequence;
    return this.#commit(draft);
  }

  importElement(selector) {
    this.#assertActive();
    const { target, rect } = this.#capture(selector);
    const located = this.state.items.find((item) => item.target?.locators.at(-1)?.value === target.locators.at(-1)?.value);
    if (located) { this.select(located.id); return this.state; }
    if (this.#scope !== null) {
      const parent = this.#draft.bounds(this.#scope);
      rect.x -= parent.x;
      rect.y -= parent.y;
    }
    const draft = this.#draft.add({ kind: "element", parent: this.#scope, rect, target,
      text: target.component?.name ?? target.observed.textExcerpt ?? target.observed.tag });
    this.#selected = draft.snapshot().sequence;
    return this.#commit(draft);
  }

  edit(id, value) { this.#assertActive(); return this.#commit(this.#draft.edit(id, value)); }
  drop(id, rect, parent) {
    this.#assertActive();
    const moved = this.#draft.edit(id, { rect });
    return this.#commit(parent === undefined ? moved : moved.reparent(id, parent));
  }
  reparent(id, parent, before) { this.#assertActive(); return this.#commit(this.#draft.reparent(id, parent, before)); }
  remove(id) {
    this.#assertActive();
    const draft = this.#draft.remove(id);
    const live = new Set(draft.snapshot().items.map((item) => item.id));
    if (!live.has(this.#selected)) this.#selected = null;
    if (!live.has(this.#scope)) this.#scope = null;
    return this.#commit(draft);
  }

  static restore(canvas, value) {
    canvas.#draft = new LayoutDraft(value);
    canvas.#selected = canvas.#scope = null;
  }

  static snapshot(canvas) { return canvas.#draft.snapshot(); }
  static bounds(canvas, id) { return canvas.#draft.bounds(id); }
}

class LayoutPanel {
  #root;
  #container;
  #adapter;
  #pick;

  constructor(layout, host, { pick, report }) {
    this.#adapter = new LayoutDraftAdapter(layout, report, LayoutCanvas.bounds);
    this.#pick = pick;
    if (!host.querySelector("[data-ba-layout-styles]")) {
      const style = document.createElement("style");
      style.dataset.baLayoutStyles = "";
      style.textContent = layoutOverlayCss;
      host.append(style);
    }
    this.#container = document.createElement("div");
    this.#container.dataset.baLayoutRoot = "";
    host.append(this.#container);
    this.#root = createRoot(this.#container);
  }

  render(active) {
    this.#container.hidden = !active;
    flushSync(() => this.#root.render(active ? createElement(LayoutOverlay, { adapter: this.#adapter, pick: this.#pick }) : null));
  }
}

globalThis.AnnotationLayout = Object.freeze({ LayoutCanvas, LayoutPanel });
