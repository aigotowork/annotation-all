(() => {
  if (globalThis.AnnotationTargetAdapters) return;

  class CanvasSceneAdapter {
    id = "canvas-scene";

    supports(element) {
      return Boolean(element && String(element.tagName || "").toLowerCase() === "canvas");
    }

    hitTest({ element, x, y }) {
      const bridge = globalThis.__ANNOTATION_CANVAS_BRIDGE__;
      if (bridge && typeof bridge.hitTest === "function") {
        try {
          const hit = bridge.hitTest({ element, x, y });
          if (hit) return { bridged: true, element, hit };
        } catch { /* fall back to canvas surface descriptor */ }
      }
      return { bridged: false, element, x, y };
    }

    describe(result, { url = globalThis.location?.href || "", includeDiagnostic = false } = {}) {
      const { bridged, element, hit } = result;
      const rect = element.getBoundingClientRect?.() ?? { x: 0, y: 0, width: 0, height: 0 };
      const viewportRect = {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
      if (bridged && hit) {
        const locators = Array.isArray(hit.locators) && hit.locators.length
          ? hit.locators
          : [{ strategy: "scene-path", value: String(hit.scenePath || hit.id || "canvas-node") }];
        return {
          schemaVersion: 1,
          adapter: this.id,
          kind: "canvas-node",
          url,
          locators,
          geometry: {
            viewportRect: hit.viewportRect ?? viewportRect,
            ...(hit.localRect ? { localRect: hit.localRect } : {}),
          },
          semantic: {
            label: String(hit.label || hit.name || "Canvas Node"),
            tagOrType: String(hit.type || "CanvasNode"),
            ...(Array.isArray(hit.hierarchyPath) ? { hierarchyPath: hit.hierarchyPath } : {}),
            ...(hit.sourceLocation ? { sourceLocation: String(hit.sourceLocation) } : {}),
          },
          ...(includeDiagnostic && hit.diagnostic ? { diagnostic: hit.diagnostic } : {}),
        };
      }
      return {
        schemaVersion: 1,
        adapter: this.id,
        kind: "canvas-surface",
        url,
        locators: [{ strategy: "bbox-ratio", value: "0,0,1,1" }],
        geometry: { viewportRect },
        semantic: {
          label: element.getAttribute?.("aria-label") || element.id || "Canvas",
          tagOrType: "CANVAS",
          boundaryHint: "未检测到 window.__ANNOTATION_CANVAS_BRIDGE__，当前按 Canvas 容器边界采集。",
        },
      };
    }
  }

  class CrossOriginFrameAdapter {
    id = "cross-origin-frame";

    supports(element) {
      if (!element || String(element.tagName || "").toLowerCase() !== "iframe") return false;
      try {
        return !element.contentDocument;
      } catch {
        return true;
      }
    }

    hitTest({ element }) {
      return { element };
    }

    describe({ element }, { url = globalThis.location?.href || "" } = {}) {
      const rect = element.getBoundingClientRect?.() ?? { x: 0, y: 0, width: 0, height: 0 };
      const src = element.getAttribute?.("src") || "";
      return {
        schemaVersion: 1,
        adapter: this.id,
        kind: "cross-origin-iframe",
        url,
        locators: [{ strategy: "iframe-src", value: src || "about:blank" }],
        geometry: {
          viewportRect: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
        },
        semantic: {
          label: element.getAttribute?.("title") || src || "Cross-origin iframe",
          tagOrType: "IFRAME",
          boundaryHint: "跨源 iframe 受浏览器同源策略隔离，仅采集外部容器位置与 src 元数据。",
        },
      };
    }
  }

  class VueComponentAdapter {
    id = "vue-component";

    #findVueInstance(element) {
      let cursor = element;
      while (cursor) {
        if (cursor.__vueParentComponent) return { version: 3, instance: cursor.__vueParentComponent, hostElement: cursor };
        if (cursor.__vue__) return { version: 2, instance: cursor.__vue__, hostElement: cursor };
        cursor = cursor.parentElement || cursor.getRootNode?.()?.host || null;
      }
      return null;
    }

    supports(element) {
      return Boolean(element && this.#findVueInstance(element));
    }

    hitTest({ element }) {
      const found = this.#findVueInstance(element);
      return found ? { element, ...found } : null;
    }

    describe({ element, version, instance }, { url = globalThis.location?.href || "", includeDiagnostic = false } = {}) {
      const rect = element.getBoundingClientRect?.() ?? { x: 0, y: 0, width: 0, height: 0 };
      const viewportRect = {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
      const hierarchyPath = [];
      let sourceLocation = null;
      let cur = instance;
      let depth = 0;
      while (cur && depth < 24) {
        const type = version === 3 ? cur.type : cur.$options;
        const name = type?.name || type?.__name || type?._componentTag || null;
        const file = type?.__file || null;
        if (!sourceLocation && file) sourceLocation = String(file);
        if (name) hierarchyPath.unshift(String(name));
        cur = version === 3 ? cur.parent : cur.$parent;
        depth++;
      }
      const label = hierarchyPath.at(-1) || "VueComponent";
      const rawProps = version === 3 ? instance.props : instance.$props;
      const safeProps = includeDiagnostic && rawProps && typeof rawProps === "object"
        ? Object.fromEntries(Object.entries(rawProps).slice(0, 12).map(([k, v]) => [
          k,
          typeof v === "string" || typeof v === "number" || typeof v === "boolean" || v === null ? v : `[${typeof v}]`,
        ]))
        : undefined;
      return {
        schemaVersion: 1,
        adapter: this.id,
        kind: "vue-component",
        url,
        locators: [
          ...(sourceLocation ? [{ strategy: "vue-file", value: sourceLocation }] : []),
          { strategy: "vue-component", value: hierarchyPath.join(" > ") || label },
        ],
        geometry: { viewportRect },
        semantic: {
          label,
          tagOrType: `Vue${version}:${label}`,
          ...(hierarchyPath.length ? { hierarchyPath } : {}),
          ...(sourceLocation ? { sourceLocation } : {}),
        },
        ...(safeProps ? { diagnostic: { vueVersion: version, props: safeProps } } : {}),
      };
    }
  }

  class WebComponentAdapter {
    id = "web-component";

    #shadowHostChain(element) {
      const chain = [];
      let cursor = element;
      while (cursor) {
        const tag = String(cursor.tagName || "").toLowerCase();
        if (tag.includes("-")) chain.unshift(tag);
        const root = cursor.getRootNode?.();
        if (root && root.host) {
          cursor = root.host;
        } else {
          break;
        }
      }
      return chain;
    }

    supports(element) {
      if (!element) return false;
      const tag = String(element.tagName || "").toLowerCase();
      if (tag.includes("-")) return true;
      const root = element.getRootNode?.();
      return Boolean(root && root.host);
    }

    hitTest({ element }) {
      const chain = this.#shadowHostChain(element);
      return chain.length ? { element, chain } : null;
    }

    describe({ element, chain }, { url = globalThis.location?.href || "" } = {}) {
      const rect = element.getBoundingClientRect?.() ?? { x: 0, y: 0, width: 0, height: 0 };
      const tag = String(element.tagName || "").toLowerCase();
      const slot = element.getAttribute?.("slot") || null;
      const label = chain.at(-1) || tag;
      return {
        schemaVersion: 1,
        adapter: this.id,
        kind: "web-component",
        url,
        locators: [{ strategy: "shadow-host-path", value: `${chain.join(" >>> ")}${tag && tag !== label ? ` >>> ${tag}` : ""}` }],
        geometry: {
          viewportRect: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
        },
        semantic: {
          label,
          tagOrType: tag.toUpperCase(),
          hierarchyPath: chain,
          ...(slot ? { slot } : {}),
        },
      };
    }
  }

  class TargetAdapterRegistry {
    #adapters = [];

    constructor(adapters = [
      new CanvasSceneAdapter(),
      new CrossOriginFrameAdapter(),
      new VueComponentAdapter(),
      new WebComponentAdapter(),
    ]) {
      this.#adapters = [...adapters];
    }

    register(adapter) {
      if (!adapter || typeof adapter.id !== "string" || typeof adapter.supports !== "function" || typeof adapter.describe !== "function") {
        throw new Error("Invalid TargetAdapter");
      }
      this.#adapters.unshift(adapter);
      return this;
    }

    list() {
      return this.#adapters.map((item) => item.id);
    }

    resolve(input, options = {}) {
      const { element } = input ?? {};
      if (!element) return null;
      for (const adapter of this.#adapters) {
        if (!adapter.supports(element, element.ownerDocument)) continue;
        const hit = typeof adapter.hitTest === "function" ? adapter.hitTest(input) : { element };
        if (hit) return adapter.describe(hit, options);
      }
      return null;
    }
  }

  class RuntimeEvidenceCollector {
    #installed = false;
    #consoleErrors = [];
    #networkFailures = [];
    #maxItems = 30;

    install() {
      if (this.#installed) return this;
      this.#installed = true;
      const push = (list, entry) => {
        list.push({ at: new Date().toISOString(), ...entry });
        if (list.length > this.#maxItems) list.shift();
      };
      if (typeof globalThis.addEventListener === "function") {
        globalThis.addEventListener("error", (event) => {
          push(this.#consoleErrors, { type: "error", message: String(event?.message || "Script error").slice(0, 500) });
        });
        globalThis.addEventListener("unhandledrejection", (event) => {
          push(this.#consoleErrors, { type: "unhandledrejection", message: String(event?.reason?.message || event?.reason || "Unhandled rejection").slice(0, 500) });
        });
      }
      if (typeof globalThis.fetch === "function") {
        const originalFetch = globalThis.fetch.bind(globalThis);
        globalThis.fetch = async (...args) => {
          const url = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
          try {
            const response = await originalFetch(...args);
            if (!response.ok) push(this.#networkFailures, { url: String(url).slice(0, 300), status: response.status });
            return response;
          } catch (error) {
            push(this.#networkFailures, { url: String(url).slice(0, 300), error: String(error?.message || error).slice(0, 200) });
            throw error;
          }
        };
      }
      return this;
    }

    snapshot() {
      return {
        installed: this.#installed,
        consoleErrors: [...this.#consoleErrors],
        networkFailures: [...this.#networkFailures],
      };
    }

    clear() {
      this.#consoleErrors = [];
      this.#networkFailures = [];
    }
  }

  const defaultRegistry = new TargetAdapterRegistry();
  const runtimeCollector = new RuntimeEvidenceCollector();

  globalThis.AnnotationTargetAdapters = Object.freeze({
    CanvasSceneAdapter,
    CrossOriginFrameAdapter,
    VueComponentAdapter,
    WebComponentAdapter,
    TargetAdapterRegistry,
    RuntimeEvidenceCollector,
    defaultRegistry,
    runtimeCollector,
  });
})();
