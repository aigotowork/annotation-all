(() => {
  if (globalThis.AnnotationAgentInspect) return;

  const encoder = new TextEncoder();
  const maxBytes = 512 * 1024;
  const maxAncestors = 60;
  const functionFiber = (fiber) => [0, 11, 14, 15].includes(fiber.tag);

  class ValueSnapshot {
    #seen = new WeakMap();
    #count = 0;
    truncated = false;

    read(value, depth = 0) {
      if (typeof value === "string") {
        if (value.length <= 512) return value;
        this.truncated = true;
        return { type: "truncated-string", value: value.slice(0, 512), length: value.length };
      }
      if (value === null || typeof value === "boolean" || Number.isFinite(value)) return value;
      if (typeof value !== "object") return { type: typeof value, ...(typeof value === "bigint" && { value: String(value) }) };
      if (value instanceof Node) return { type: "dom-node", name: value.nodeName };
      if (this.#seen.has(value)) return { type: "reference", id: this.#seen.get(value) };
      if (depth >= 8 || this.#count >= 128) {
        this.truncated = true;
        return { type: "truncated" };
      }
      const id = ++this.#count;
      this.#seen.set(value, id);
      try {
        const keys = Object.keys(value);
        if (keys.length > 24) this.truncated = true;
        const fields = keys.slice(0, 24).map((key) => {
          const descriptor = Object.getOwnPropertyDescriptor(value, key);
          return [key.slice(0, 120), descriptor && "value" in descriptor ? this.read(descriptor.value, depth + 1) : { type: "accessor" }];
        });
        return { type: Array.isArray(value) ? "array" : "object", id, fields };
      } catch {
        return { type: "unreadable", id };
      }
    }
  }

  class FiberReader {
    #target;
    #ids = new Map();

    constructor(element) {
      const key = Object.keys(element).find((name) => name.startsWith("__reactFiber$") || name.startsWith("__reactInternalInstance$"));
      const fiber = key && element[key];
      this.#target = fiber?.alternate && this.#active(fiber.alternate) ? fiber.alternate : fiber;
    }

    #active(fiber) {
      for (let node = fiber, hops = 0; node && hops < 256; node = node.return, hops++) {
        if (node.tag === 3) return node.stateNode?.current === node;
      }
      return false;
    }

    #name(fiber) {
      const type = fiber.elementType ?? fiber.type;
      if (!type || typeof type === "string") return null;
      const name = type.displayName || type.name || type.render?.displayName || type.render?.name || type.type?.name;
      return typeof name === "string" && name.trim() ? name.trim().slice(0, 120) : null;
    }

    #source(fiber) {
      const debug = fiber._debugSource;
      if (typeof debug?.fileName === "string" && Number.isInteger(debug.lineNumber)) {
        return `${debug.fileName}:${debug.lineNumber}${Number.isInteger(debug.columnNumber) ? `:${debug.columnNumber}` : ""}`.slice(0, 1024);
      }
      const stack = fiber._debugStack?.stack;
      if (typeof stack !== "string") return null;
      const location = stack.split("\n").find((line) => /\.(?:tsx?|jsx?|mjs|vue)(?:\?[^\s):]*)?:\d+:\d+/.test(line) && !/node_modules|react-dom/.test(line));
      return location?.trim().slice(0, 1024) || null;
    }

    #id(fiber) {
      if (!fiber || typeof fiber !== "object") return null;
      if (!this.#ids.has(fiber)) this.#ids.set(fiber, this.#ids.size + 1);
      return this.#ids.get(fiber);
    }

    #hooks(fiber, values) {
      if (!functionFiber(fiber) || !fiber.memoizedState) return [];
      const hooks = [];
      const seen = new Set();
      for (let hook = fiber.memoizedState; hook && hooks.length < 24 && !seen.has(hook); hook = hook.next) {
        seen.add(hook);
        hooks.push({ index: hooks.length, value: values.read(hook.memoizedState), queued: Boolean(hook.queue) });
      }
      return hooks;
    }

    read(detail = true) {
      if (!this.#target) return null;
      const components = [];
      const ancestors = [];
      for (let fiber = this.#target; fiber && ancestors.length < maxAncestors && !ancestors.includes(fiber); fiber = fiber.return) {
        ancestors.push(fiber);
        const name = this.#name(fiber);
        if (name) components.push({ fiber, name, source: this.#source(fiber) });
      }
      if (!components.length) return null;
      const component = {
        name: components[0].name,
        source: components.find(({ source }) => source)?.source ?? null,
        componentPath: components.map(({ name }) => name).reverse(),
      };
      if (!detail) return { component };

      for (const fiber of ancestors) this.#id(fiber);
      const nodes = [];
      const values = new ValueSnapshot();
      let remaining = maxBytes - 4096;
      for (const fiber of ancestors) {
        const node = {
          id: this.#id(fiber),
          tag: fiber.tag,
          key: typeof fiber.key === "string" ? fiber.key.slice(0, 120) : null,
          name: this.#name(fiber),
          source: this.#source(fiber),
          return: this.#id(fiber.return),
          child: this.#id(fiber.child),
          sibling: this.#id(fiber.sibling),
          alternate: this.#id(fiber.alternate),
          props: values.read(fiber.memoizedProps),
          hooks: this.#hooks(fiber, values),
          state: functionFiber(fiber) ? { type: "hooks" } : values.read(fiber.memoizedState),
        };
        remaining -= encoder.encode(JSON.stringify(node)).length;
        if (remaining < 0) break;
        nodes.push(node);
      }
      const included = new Set(nodes.map(({ id }) => id));
      return {
        component,
        diagnostic: {
          version: 1,
          capturedAt: new Date().toISOString(),
          scope: "target-and-ancestors",
          targetId: this.#id(this.#target),
          truncated: values.truncated || nodes.length < ancestors.length || ancestors.length === maxAncestors,
          omittedNodeIds: [...this.#ids.values()].filter((id) => !included.has(id)),
          nodes,
        },
      };
    }
  }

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
    const react = new FiberReader(el).read(detail === true);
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
      ...(react?.component ? { component: react.component } : {}),
      ...(react?.diagnostic ? { diagnostic: react.diagnostic } : {}),
    };
  }

  globalThis.AnnotationAgentInspect = Object.freeze({
    inspectTarget,
    inspectAll(selectors, options) {
      return (selectors ?? []).map((sel) => inspectTarget(sel, options));
    },
  });
})();
