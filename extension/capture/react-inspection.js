(() => {
  if (globalThis.AnnotationReactInspection) return;

  const inspectEvent = "annotation-all:inspect-react";
  const resultEvent = "annotation-all:react-inspection";
  const encoder = new TextEncoder();
  const requestId = globalThis.annotationRandomId;
  const { FiberInspector, limits } = globalThis.AnnotationFiberCore ?? {};
  const maxBytes = limits?.maxBytes ?? 512 * 1024;
  const maxTreeNodes = limits?.maxTreeNodes ?? 500;
  const maxAncestors = limits?.maxAncestors ?? 60;

  class ReactInspectionPort {
    static listen() {
      if (!FiberInspector) return;
      window.addEventListener(inspectEvent, (event) => {
        const target = event.composedPath()[0];
        if (!(target instanceof Element) || !target.isConnected || typeof event.detail !== "string") return;
        try {
          const { request, detail, structure } = JSON.parse(event.detail);
          if (typeof request !== "string") return;
          const result = new FiberInspector(target).read(detail === true, structure === true);
          if (result) window.dispatchEvent(new CustomEvent(resultEvent, { detail: JSON.stringify({ request, result }) }));
        } catch { /* Unreadable React internals do not prevent DOM capture. */ }
      }, true);
    }

    inspect(target, detail = false, structure = false) {
      const request = requestId();
      const owner = target.ownerDocument.defaultView;
      if (!owner) return undefined;
      let result;
      const receive = (event) => {
        if (typeof event.detail !== "string" || event.detail.length > maxBytes * 2) return;
        try {
          const reply = JSON.parse(event.detail);
          if (reply.request !== request) return;
          const { summary, diagnostic, tree, componentId } = reply.result ?? {};
          if (typeof summary?.name !== "string" || summary.name.length > 120 ||
              !Array.isArray(summary.componentPath) || !summary.componentPath.length || summary.componentPath.length > maxAncestors ||
              !summary.componentPath.every((name) => typeof name === "string" && name.length <= 120) ||
              !(summary.source === null || (typeof summary.source === "string" && summary.source.length <= 1024))) return;
          result = { summary, ...(detail && encoder.encode(JSON.stringify(diagnostic) ?? "").length <= maxBytes && { diagnostic }),
            ...(structure && Array.isArray(tree) && tree.length <= maxTreeNodes && { tree, componentId }) };
        } catch { /* The host document can also emit events. */ }
      };
      owner.addEventListener(resultEvent, receive);
      try {
        target.dispatchEvent(new CustomEvent(inspectEvent, { composed: true, detail: JSON.stringify({ request, detail, structure }) }));
      } finally {
        owner.removeEventListener(resultEvent, receive);
      }
      return result;
    }
  }

  globalThis.AnnotationReactInspection = ReactInspectionPort;
  if (globalThis === window && window.parent !== window) ReactInspectionPort.listen();
})();
