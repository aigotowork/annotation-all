(() => {
  if (globalThis.AnnotationReactInspection) return;

  const inspectEvent = "annotation-all:inspect-react";
  const resultEvent = "annotation-all:react-inspection";
  const encoder = new TextEncoder();
  const maxBytes = 512 * 1024;
  const maxTreeNodes = 500;
  const maxVisitedFibers = 10000;
  const maxTreeDepth = 20;
  const maxAncestors = 60;
  const requestId = globalThis.annotationRandomId;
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

  class ReactInspection {
    #target;
    #ids = new Map();

    constructor(target) {
      const key = Object.keys(target).find((name) => name.startsWith("__reactFiber$") || name.startsWith("__reactInternalInstance$"));
      const fiber = key && target[key];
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
      return typeof name === "string" ? name.slice(0, 120) : null;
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

    #structure(root) {
      const nodes = [];
      const visited = new Set();
      const walk = (fiber, parent = null, level = 0) => {
        if (!fiber || visited.has(fiber) || visited.size >= maxVisitedFibers || nodes.length >= maxTreeNodes || level > maxTreeDepth) return;
        visited.add(fiber);
        const name = this.#name(fiber);
        if (name) {
          const id = this.#id(fiber);
          nodes.push({ id, parent, level, name });
          parent = id;
          level++;
        } else if (parent !== null && fiber.stateNode instanceof Element) {
          const item = nodes.find(({ id }) => id === parent);
          if (item && !item.host) {
            const { x, y, width, height } = fiber.stateNode.getBoundingClientRect();
            item.host = { x, y, width, height };
          }
        }
        for (let child = fiber.child; child && !visited.has(child) && visited.size < maxVisitedFibers; child = child.sibling) {
          const before = visited.size;
          walk(child, parent, level);
          if (visited.size === before) break;
        }
      };
      walk(root);
      return nodes;
    }

    read(detail, structure) {
      if (!this.#target) return null;
      const components = [];
      const ancestors = [];
      for (let fiber = this.#target; fiber && ancestors.length < maxAncestors && !ancestors.includes(fiber); fiber = fiber.return) {
        ancestors.push(fiber);
        const name = this.#name(fiber);
        if (name) components.push({ fiber, name, source: this.#source(fiber) });
      }
      if (!components.length) return null;
      const summary = { name: components[0].name, source: components.find(({ source }) => source)?.source ?? null,
        componentPath: components.map(({ name }) => name).reverse() };
      if (!detail) return { summary, ...(structure && {
        tree: this.#structure(components.at(-1).fiber), componentId: this.#id(components[0].fiber),
      }) };

      for (const fiber of ancestors) this.#id(fiber);
      const nodes = [];
      const values = new ValueSnapshot();
      let remaining = maxBytes - 4096;
      for (const fiber of ancestors) {
        const node = { id: this.#id(fiber), tag: fiber.tag, key: typeof fiber.key === "string" ? fiber.key.slice(0, 120) : null,
          name: this.#name(fiber), source: this.#source(fiber), return: this.#id(fiber.return), child: this.#id(fiber.child),
          sibling: this.#id(fiber.sibling), alternate: this.#id(fiber.alternate),
          props: values.read(fiber.memoizedProps), hooks: this.#hooks(fiber, values),
          state: functionFiber(fiber) ? { type: "hooks" } : values.read(fiber.memoizedState) };
        remaining -= encoder.encode(JSON.stringify(node)).length;
        if (remaining < 0) break;
        nodes.push(node);
      }
      const included = new Set(nodes.map(({ id }) => id));
      return { summary, diagnostic: { version: 1, capturedAt: new Date().toISOString(), scope: "target-and-ancestors",
        targetId: this.#id(this.#target), truncated: values.truncated || nodes.length < ancestors.length || ancestors.length === maxAncestors,
        omittedNodeIds: [...this.#ids.values()].filter((id) => !included.has(id)), nodes } };
    }
  }

  class ReactInspectionPort {
    static listen() {
      window.addEventListener(inspectEvent, (event) => {
        const target = event.composedPath()[0];
        if (!(target instanceof Element) || !target.isConnected || typeof event.detail !== "string") return;
        try {
          const { request, detail, structure } = JSON.parse(event.detail);
          if (typeof request !== "string") return;
          const result = new ReactInspection(target).read(detail === true, structure === true);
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
