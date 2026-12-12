(() => {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

  globalThis.annotationRandomId ??= function randomId() {
    let id = "";
    const bytes = new Uint8Array(12);
    while (id.length < bytes.length) {
      crypto.getRandomValues(bytes);
      for (const byte of bytes) {
        if (byte >= 248) continue;
        id += alphabet[byte % alphabet.length];
        if (id.length === bytes.length) break;
      }
    }
    return id;
  };
})();
