(() => {
  if (globalThis.AnnotationDocumentObjects) return;

  const requestEvent = "annotation-all:object-request";
  const responseEvent = "annotation-all:object-response";
  const rootId = "document";
  const newId = globalThis.annotationRandomId;

  // The concrete class's public prototype is the wire contract. Private methods,
  // instance fields and inherited members never cross the isolated-world boundary.
  class DocumentObject {
    static members(object) {
      const prototype = Object.getPrototypeOf(object);
      return Object.entries(Object.getOwnPropertyDescriptors(prototype))
        .filter(([name, member]) => name !== "constructor" && (member.get || typeof member.value === "function"));
    }
  }

  class DocumentObjectHost {
    #objects = new Map();
    #references = new WeakMap();

    constructor(root, reconcile) {
      this.#objects.set(rootId, root);
      window.addEventListener(requestEvent, (event) => {
        if (typeof event.detail !== "string") return;
        let call;
        try { call = JSON.parse(event.detail); } catch { return; }
        if (typeof call?.request !== "string" || typeof call.object !== "string" || !Array.isArray(call.args)) return;
        const send = (response) => window.dispatchEvent(new CustomEvent(responseEvent,
          { detail: JSON.stringify({ request: call.request, ...response }) }));
        try {
          reconcile();
          const response = this.#dispatch(call);
          if (response instanceof Promise) void response.then(send, (error) => send({ error: error.message }));
          else send(response);
        } catch (error) {
          send({ error: error.message });
        }
      });
    }

    release(object) {
      this.#objects.delete(this.#references.get(object));
      this.#references.delete(object);
    }

    #dispatch({ object: id, member: name, args }) {
      const object = this.#objects.get(id);
      if (!object) throw new Error("此对象已关闭或不属于当前页面会话");
      const members = DocumentObject.members(object);
      if (id === rootId && name === null) return { reference: id, members: this.#describe(members) };
      const member = members.find(([key]) => key === name)?.[1];
      if (!member || (member.get && args.length)) throw new Error("未知的对象成员");
      const value = member.get ? member.get.call(object) : member.value.apply(object, args);
      if (value instanceof Promise) return value.then((result) => this.#encode(result));
      return this.#encode(value);
    }

    #encode(value) {
      if (!(value instanceof DocumentObject)) return { value };
      let reference = this.#references.get(value);
      if (!reference) {
        reference = newId();
        this.#references.set(value, reference);
        this.#objects.set(reference, value);
      }
      return { reference, members: this.#describe(DocumentObject.members(value)) };
    }

    #describe(members) { return members.map(([name, member]) => [name, member.get ? "property" :
      member.value.constructor.name === "AsyncFunction" ? "async" : "method"]); }
  }

  class DocumentObjectClient {
    #handles = new Map();

    connect() { return this.#call(rootId, null, []); }

    #call(object, member, args, asynchronous = false) {
      const request = newId();
      let response;
      const receive = (event) => {
        if (typeof event.detail !== "string") return;
        try {
          const reply = JSON.parse(event.detail);
          if (reply?.request === request) {
            response = reply;
            complete?.();
          }
        } catch { /* Ignore unrelated page events. */ }
      };
      let complete;
      const dispatch = () => window.dispatchEvent(new CustomEvent(requestEvent, { detail: JSON.stringify({ request, object, member, args }) }));
      const read = () => {
        if (!response || response.error) throw new Error(response?.error ?? "标注扩展未连接");
        return response.reference ? this.#handle(response.reference, response.members) : response.value;
      };
      window.addEventListener(responseEvent, receive);
      if (asynchronous) return new Promise((resolve, reject) => {
        const timer = setTimeout(() => complete(), 30000);
        complete = () => {
          clearTimeout(timer);
          window.removeEventListener(responseEvent, receive);
          try { resolve(read()); } catch (error) { reject(error); }
        };
        try { dispatch(); } catch { complete(); }
      });
      try {
        dispatch();
      } finally {
        window.removeEventListener(responseEvent, receive);
      }
      return read();
    }

    #handle(reference, members) {
      const cached = this.#handles.get(reference)?.deref();
      if (cached) return cached;
      const handle = Object.create(null);
      if (reference === rootId) Object.defineProperty(handle, "subscribe", { enumerable: true, value: (listener) => {
        if (typeof listener !== "function") throw new TypeError("A workspace listener is required");
        const receive = (event) => {
          if (["images", "workspace"].includes(event.detail)) listener(event.detail);
        };
        window.addEventListener("annotation:change", receive);
        return () => window.removeEventListener("annotation:change", receive);
      } });
      for (const [name, kind] of members) {
        const invoke = (...args) => this.#call(reference, name, args, kind === "async");
        Object.defineProperty(handle, name, { enumerable: true, ...(kind === "property" ? { get: invoke } : { value: invoke }) });
      }
      this.#handles.set(reference, new WeakRef(handle));
      this.#collected.register(handle, reference);
      return Object.freeze(handle);
    }

    #collected = new FinalizationRegistry((reference) => {
      if (!this.#handles.get(reference)?.deref()) this.#handles.delete(reference);
    });
  }

  globalThis.AnnotationDocumentObjects = Object.freeze({ DocumentObject, DocumentObjectHost, DocumentObjectClient });
})();
