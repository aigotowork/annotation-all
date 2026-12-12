(() => {
  if (globalThis.AnnotationDomain) return;

  class Annotation {
    #id;
    #label;
    #body;
    #resources;
    #changes;

    constructor(id, label, content) {
      this.#id = id;
      this.#label = label;
      this.edit(content);
    }

    get id() { return this.#id; }

    edit({ body, resources, styleChanges }) {
      if (typeof body !== "string" || body.trim().length > 2000) throw new Error("评论最多 2000 字");
      const entries = structuredClone(resources);
      const byId = new Map(entries.map((entry) => [entry.id, entry]));
      if (byId.size !== entries.length) throw new Error("资料编号重复");
      for (const change of styleChanges) {
        if (byId.get(change.elementResourceId)?.kind !== "dom-element") throw new Error("样式调整缺少对应元素");
      }
      this.#body = body;
      this.#resources = entries;
      this.#changes = structuredClone(styleChanges);
    }

    snapshot() {
      return {
        id: this.id,
        label: this.#label,
        body: this.#body,
        resources: structuredClone(this.#resources),
        styleChanges: structuredClone(this.#changes),
      };
    }
  }

  class MarkerLayout {
    #points = new Map();

    move(id, { x, y }) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("无效的标记坐标");
      this.#points.set(id, { x, y });
    }

    has(id) { return this.#points.has(id); }
    keys() { return this.#points.keys(); }
    remove(id) { this.#points.delete(id); }
    clear() { this.#points.clear(); }

    positions({ width, height }) {
      const clamp = (coordinate, extent) => extent < 28 ? extent / 2 : Math.max(14, Math.min(coordinate, extent - 14));
      return new Map([...this.#points].map(([id, { x, y }]) =>
        [id, { x: clamp(x, width), y: clamp(y, height) }]));
    }
  }

  class AnnotationDraft {
    #annotations = new Map();
    #nextLabel = 1;
    #layout = new MarkerLayout();
    #resourceLayouts = new Map();

    create(id, content, point, label = this.#nextLabel) {
      const annotation = new Annotation(id, label, content);
      this.#nextLabel = Math.max(label + 1, this.#nextLabel);
      this.#layout.move(annotation.id, point);
      this.#annotations.set(annotation.id, annotation);
      return annotation;
    }

    edit(id, content) {
      const annotation = this.#annotations.get(id);
      if (!annotation) throw new Error("找不到这条标注");
      annotation.edit(content);
      return annotation;
    }

    moveMarker(id, point) {
      if (!this.#annotations.has(id)) throw new Error("找不到这条标注");
      this.#layout.move(id, point);
    }

    positions(viewport) { return this.#layout.positions(viewport); }

    syncResourceMarkers(id, origins) {
      const layout = this.#resourceLayouts.get(id) ?? new MarkerLayout();
      const current = new Set(origins.keys());
      const annotation = this.#annotations.get(id);
      const resourceIds = new Set(annotation.snapshot().resources.map((entry) => entry.id));
      for (const [resourceId, point] of origins) {
        if (!resourceIds.has(resourceId)) throw new Error("标记缺少对应资料");
        if (!layout.has(resourceId)) layout.move(resourceId, point);
      }
      for (const resourceId of layout.keys()) {
        if (!current.has(resourceId)) layout.remove(resourceId);
      }
      this.#resourceLayouts.set(id, layout);
    }

    resourcePositions(id, viewport) {
      return this.#resourceLayouts.get(id)?.positions(viewport) ?? new Map();
    }

    moveResourceMarker(id, resourceId, point) {
      const layout = this.#resourceLayouts.get(id);
      if (!layout?.has(resourceId)) throw new Error("找不到资料标记");
      layout.move(resourceId, point);
    }

    remove(id) {
      if (!this.#annotations.delete(id)) return false;
      this.#layout.remove(id);
      this.#resourceLayouts.delete(id);
      return true;
    }

    clear() {
      this.#annotations.clear();
      this.#nextLabel = 1;
      this.#layout.clear();
      this.#resourceLayouts.clear();
    }
  }

  globalThis.AnnotationDomain = Object.freeze({ Annotation, AnnotationDraft });
})();
