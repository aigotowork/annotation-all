import { decodeBinaries, encodeBinaries } from "./stored-binaries.js";

const encode = (entry) => encodeBinaries(entry, (base64) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)));
const decode = (entry) => decodeBinaries(entry, (bytes) => {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 32768) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  }
  return btoa(binary);
});

function value(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

class ResourceTransaction {
  constructor(transaction) {
    this.catalog = transaction.objectStore("catalog");
    this.roots = transaction.objectStore("roots");
    this.settingsStore = transaction.objectStore("settings");
  }

  headers() { return value(this.catalog.getAll()); }
  header(rootId) { return value(this.catalog.get(rootId)); }
  get(rootId) { return value(this.roots.get(rootId)).then(decode); }
  put(header, resource) { return Promise.all([value(this.catalog.put(header)), value(this.roots.put(encode(resource), header.rootId))]); }
  remove(rootId) { return Promise.all([value(this.catalog.delete(rootId)), value(this.roots.delete(rootId))]); }

  setting(key, ...values) {
    if (!values.length) return value(this.settingsStore.get(key)).then(decode);
    return value(values[0] === null ? this.settingsStore.delete(key) : this.settingsStore.put(encode(values[0]), key));
  }

  keys(prefix) { return value(this.settingsStore.getAllKeys(IDBKeyRange.bound(prefix, prefix + "\uffff"))); }
  clear() {
    return Promise.all([value(this.catalog.clear()), value(this.roots.clear()), value(this.settingsStore.clear())]);
  }
}

export class IndexedDbResourceRepository {
  clear() {
    return this.transact("readwrite", (records) => records.clear());
  }

  async transact(mode, operation) {
    const opening = indexedDB.open("annotation-all-library-numeric", 1);
    opening.onupgradeneeded = () => {
      const db = opening.result;
      db.createObjectStore("roots");
      db.createObjectStore("catalog", { keyPath: "rootId" });
      db.createObjectStore("settings");
    };
    const db = await value(opening);
    try {
      const transaction = db.transaction(["roots", "catalog", "settings"], mode);
      const settled = new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error ?? new Error("素材库操作中断"));
      });
      settled.catch(() => {});
      try {
        const result = await operation(new ResourceTransaction(transaction));
        await settled;
        return result;
      } catch (error) {
        try { transaction.abort(); } catch { /* Already settled. */ }
        throw error;
      }
    } finally {
      db.close();
    }
  }
}
