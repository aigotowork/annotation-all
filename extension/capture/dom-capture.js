(() => {
  if (globalThis.AnnotationDomCapture) return;

  function pointInViewport(x, y) {
    return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 &&
      x < innerWidth && y < innerHeight;
  }

  function bounds(element) {
    let { x, y, width, height } = element.getBoundingClientRect();
    for (let view = element.ownerDocument.defaultView; view?.frameElement; view = view.parent) {
      const frame = view.frameElement;
      const rect = frame.getBoundingClientRect();
      const scaleX = rect.width / (frame.offsetWidth || rect.width || 1);
      const scaleY = rect.height / (frame.offsetHeight || rect.height || 1);
      x = rect.x + (frame.clientLeft + x) * scaleX;
      y = rect.y + (frame.clientTop + y) * scaleY;
      width *= scaleX;
      height *= scaleY;
    }
    return { x, y, width, height };
  }

  function center(rect) {
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }

  function selectorFor(element) {
    const root = element.getRootNode();
    const segments = [];
    for (let node = element; node; node = node.parentElement) {
      const id = node.id && "#" + CSS.escape(node.id);
      if (id && root.querySelectorAll(id).length === 1) {
        segments.unshift(id);
        break;
      }
      const siblings = Array.from(node.parentNode.children).filter((child) => child.localName === node.localName);
      const tag = CSS.escape(node.localName);
      segments.unshift(siblings.length > 1 ? tag + ":nth-of-type(" + (siblings.indexOf(node) + 1) + ")" : tag);
    }
    const selector = segments.join(" > ");
    if (root.host) return selectorFor(root.host) + " >>> " + selector;
    const frame = element.ownerDocument.defaultView?.frameElement;
    return frame ? selectorFor(frame) + " ::frame " + selector : selector;
  }

  class ElementLocator {
    static find(path, { ignoreHost = null } = {}) {
      let root = document;
      let element;
      const parts = path.split(/ (>>>|::frame) /);
      for (let index = 0; index < parts.length; index += 2) {
        const matches = root?.querySelectorAll(parts[index]);
        if (matches?.length !== 1 || (ignoreHost && matches[0] === ignoreHost)) {
          return { status: matches?.length > 1 ? "ambiguous" : "missing" };
        }
        element = matches[0];
        root = parts[index + 1] === "::frame" ? element.contentDocument : element.shadowRoot;
      }
      return { status: "matched", element };
    }
  }

  function elementDetails(element, style = getComputedStyle(element)) {
    const properties = {};
    const computedStyle = {};
    const owner = element.ownerDocument;
    const baseline = owner.createElementNS(element.namespaceURI, element.localName);
    for (const name of ["value", "checked", "selected", "disabled", "readOnly", "multiple", "indeterminate", "open", "hidden", "tabIndex", "scrollTop", "scrollLeft", "clientWidth", "clientHeight", "scrollWidth", "scrollHeight"]) {
      const value = element[name];
      if (["string", "boolean", "number"].includes(typeof value) && value !== baseline[name]) properties[name] = value;
    }
    const host = owner.createElement("div");
    host.style.cssText = "all: initial !important; position: fixed !important; opacity: 0 !important; pointer-events: none !important; z-index: -2147483648 !important;";
    host.setAttribute("aria-hidden", "true");
    host.attachShadow({ mode: "closed" }).append(baseline);
    owner.documentElement.append(host);
    try {
      const baselineStyle = owner.defaultView.getComputedStyle(baseline);
      for (const name of style) {
        const value = style.getPropertyValue(name).trim();
        if (value && value !== baselineStyle.getPropertyValue(name).trim()) computedStyle[name] = value;
      }
    } finally {
      host.remove();
    }
    return {
      capturedAt: new Date().toISOString(),
      classes: [...element.classList],
      attributes: Object.fromEntries([...element.attributes].map(({ name, value }) => [name, value])),
      inlineStyle: element.getAttribute("style") ?? "",
      computedStyle,
      properties,
    };
  }

  function elementAt(x, y, { ignoreHost = null } = {}) {
    ignoreHost?.setAttribute("data-annotation-hit-test", "");
    try {
      let element = document.elementFromPoint(x, y);
      while (element) {
        let nested;
        if (element.shadowRoot) nested = element.shadowRoot.elementFromPoint(x, y);
        else if (element.localName === "iframe" && element.contentDocument) {
          const rect = element.getBoundingClientRect();
          if (!rect.width || !rect.height) break;
          x = (x - rect.x) * element.offsetWidth / rect.width - element.clientLeft;
          y = (y - rect.y) * element.offsetHeight / rect.height - element.clientTop;
          nested = element.contentDocument.elementFromPoint(x, y);
          if (nested === element.contentDocument.body || nested === element.contentDocument.documentElement) break;
        }
        if (!nested || nested === element) break;
        element = nested;
      }
      return element;
    } finally {
      ignoreHost?.removeAttribute("data-annotation-hit-test");
    }
  }

  globalThis.AnnotationDomCapture = Object.freeze({
    pointInViewport,
    bounds,
    center,
    selectorFor,
    ElementLocator,
    elementDetails,
    elementAt,
  });
})();
