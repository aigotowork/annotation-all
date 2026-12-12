(() => {
  if (globalThis.AnnotationComponentStructure) return;
  const { DocumentObject } = globalThis.AnnotationDocumentObjects;

  class ComponentStructure extends DocumentObject {
    #target;
    #ancestors = [];
    #focus = null;
    #dom = [];
    #tree = [];
    #componentId = null;
    #depth = 2;
    #hover = null;
    #frame;
    #change;
    #select;

    constructor(change, select) {
      super();
      this.#change = change;
      this.#select = select;
    }

    get state() {
      const focused = this.#ancestors.findIndex(({ id }) => id === this.#focus);
      const root = this.#tree.find(({ id }) => id === (this.#focus ?? this.#componentId));
      const visible = new Set();
      const tree = this.#tree.filter(({ id, parent, level }) => {
        if (!root || (id !== root.id && !visible.has(parent)) || level >= root.level + this.#depth) return false;
        visible.add(id);
        return true;
      });
      return { active: Boolean(this.#target?.isConnected), focused: this.#focus, depth: this.#depth,
        hovered: this.#hover, tree: structuredClone(tree),
        components: structuredClone(focused < 0 ? this.#ancestors : this.#ancestors.slice(focused)),
        dom: structuredClone(this.#dom) };
    }

    focus(id) {
      if (!this.#target?.isConnected || !this.#tree.some((entry) => entry.id === id)) return false;
      this.#focus = id;
      this.#change();
      return true;
    }

    returnToFullPath() {
      this.#focus = null;
      this.#change();
    }

    setDepth(depth) {
      if (!Number.isInteger(depth) || depth < 1 || depth > 20) return false;
      this.#depth = depth;
      this.#change();
      return true;
    }

    annotate() {
      if (!this.#target?.isConnected) return false;
      return this.#select(this.#target);
    }

    static inspect(structure, target, result) {
      structure.#target = target;
      structure.#focus = null;
      structure.#hover = null;
      structure.#depth = 2;
      structure.#tree = result?.tree ?? [];
      structure.#componentId = result?.componentId ?? null;
      structure.#frame = target.ownerDocument.defaultView;
      structure.#ancestors = [];
      for (let entry = structure.#tree.find(({ id }) => id === structure.#componentId); entry;
        entry = structure.#tree.find(({ id }) => id === entry.parent)) structure.#ancestors.unshift(entry);
      structure.#dom = [];
      for (let node = target; node && structure.#dom.length < 40; node = node.parentElement ?? node.getRootNode().host) {
        structure.#dom.unshift({ tag: node.localName, id: node.id || null, childCount: node.children.length });
      }
      structure.#change();
    }

    static hover(structure, name) { structure.#hover = name ?? null; }

    static highlight(structure) {
      const item = structure.#tree.find(({ id }) => id === (structure.#focus ?? structure.#componentId));
      if (!item?.host || !structure.#target?.isConnected) return null;
      const rect = { ...item.host };
      for (let view = structure.#frame; view?.frameElement; view = view.parent) {
        const frame = view.frameElement;
        const outer = frame.getBoundingClientRect();
        const x = outer.width / (frame.offsetWidth || outer.width || 1);
        const y = outer.height / (frame.offsetHeight || outer.height || 1);
        Object.assign(rect, { x: outer.x + (frame.clientLeft + rect.x) * x, y: outer.y + (frame.clientTop + rect.y) * y,
          width: rect.width * x, height: rect.height * y });
      }
      return rect;
    }

    static reset(structure) {
      structure.#target = null;
      structure.#focus = null;
      structure.#ancestors = [];
      structure.#dom = [];
      structure.#tree = [];
      structure.#componentId = structure.#hover = null;
    }
  }

  globalThis.AnnotationComponentStructure = ComponentStructure;
})();
