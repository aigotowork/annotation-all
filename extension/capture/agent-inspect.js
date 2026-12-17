(() => {
  if (globalThis.AnnotationAgentInspect) return;

  function querySelectorDeep(selector) {
    if (typeof selector !== "string" || !selector.trim()) return null;
    const parts = selector.split(/\s*>>>\s*/);
    let root = document;
    let current = null;
    for (const part of parts) {
      current = root?.querySelector?.(part.trim()) ?? null;
      if (!current) return null;
      root = current.shadowRoot ?? current;
    }
    return current;
  }

  function buildCssPath(el) {
    if (el.id) return `#${CSS.escape(el.id)}`;
    const parts = [];
    for (let node = el; node && node.nodeType === 1 && parts.length < 6; node = node.parentElement) {
      let seg = node.tagName.toLowerCase();
      if (node.id) { parts.unshift(`#${CSS.escape(node.id)}`); break; }
      const cls = [...node.classList].filter((c) => c && !/^css-|^sc-/.test(c)).slice(0, 2);
      if (cls.length) seg += `.${cls.map((c) => CSS.escape(c)).join(".")}`;
      parts.unshift(seg);
    }
    return parts.join(" > ") || el.tagName.toLowerCase();
  }

  function readDetails(el) {
    const attributes = {};
    for (const attr of [...el.attributes].slice(0, 20)) {
      attributes[attr.name] = String(attr.value).slice(0, 200);
    }
    const style = globalThis.getComputedStyle?.(el);
    const computedStyle = style ? {
      display: style.display,
      position: style.position,
      width: style.width,
      height: style.height,
      color: style.color,
      backgroundColor: style.backgroundColor,
      fontSize: style.fontSize,
      overflow: style.overflow,
    } : {};
    return {
      classes: [...el.classList].slice(0, 24),
      attributes,
      computedStyle,
      properties: {
        role: el.getAttribute("role") || "",
        tabIndex: el.tabIndex,
        disabled: Boolean(el.disabled),
      },
    };
  }

  function inspectTarget(selectorOrElement, { detail = true } = {}) {
    const el = selectorOrElement instanceof Element
      ? selectorOrElement
      : querySelectorDeep(selectorOrElement);
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 240);
    const accessibleName = (
      el.getAttribute("aria-label") ||
      el.getAttribute("title") ||
      el.getAttribute("alt") ||
      el.getAttribute("placeholder") ||
      ""
    ).trim().slice(0, 240);
    const FiberInspector = globalThis.AnnotationFiberCore?.FiberInspector;
    const react = FiberInspector ? new FiberInspector(el).read(detail === true) : null;
    const adapterDescriptor = globalThis.AnnotationTargetAdapters?.defaultRegistry?.resolve(
      { element: el, x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) },
      { url: globalThis.location?.href || "", includeDiagnostic: detail === true },
    );
    return {
      selector: typeof selectorOrElement === "string" ? selectorOrElement.trim() : buildCssPath(el),
      tag: el.tagName,
      ...(text ? { textExcerpt: text } : {}),
      ...(accessibleName ? { accessibleName } : {}),
      rect: {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      },
      details: readDetails(el),
      ...(react?.summary ? { component: react.summary } : {}),
      ...(react?.diagnostic ? { diagnostic: react.diagnostic } : {}),
      ...(adapterDescriptor ? { targetDescriptor: adapterDescriptor } : {}),
    };
  }

  globalThis.AnnotationAgentInspect = Object.freeze({
    inspectTarget,
    inspectAll(selectors, options) {
      return (selectors ?? []).map((sel) => inspectTarget(sel, options));
    },
    installRuntimeCollector() {
      globalThis.AnnotationTargetAdapters?.runtimeCollector?.install();
      return true;
    },
    readRuntimeEvidence() {
      return globalThis.AnnotationTargetAdapters?.runtimeCollector?.snapshot() ?? { installed: false, consoleErrors: [], networkFailures: [] };
    },
  });
})();
