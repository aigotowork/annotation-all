const imageExtensions = Object.freeze({
  "image/png": "png", "image/jpeg": "jpeg", "image/gif": "gif",
  "image/webp": "webp", "image/avif": "avif", "image/bmp": "bmp",
});

export class Attachment {
  static supports(kind) { return kind === "image" || kind === "file"; }

  static dataUrl(value) {
    const match = typeof value === "string" && /^(data:([^,]*);base64,)(.*)$/.exec(value);
    if (!match) return null;
    const [, prefix, mimeType, base64] = match;
    return this.validBase64(base64) ? { prefix, mimeType, base64 } : null;
  }

  static validBase64(value) {
    if (typeof value !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) return false;
    const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
    return (value.length - padding) % 4 !== 1 && (!padding || value.length % 4 === 0);
  }

  static import({ dataUrl, originalDataUrl, ...data }) {
    const content = this.dataUrl(dataUrl);
    const original = this.dataUrl(originalDataUrl);
    if (!content || (originalDataUrl !== undefined && !original)) throw new Error("文件内容无效");
    return { ...data, mimeType: data.mimeType || content.mimeType || "application/octet-stream", content: content.base64,
      ...(original && { original: { mimeType: original.mimeType, content: original.base64 } }) };
  }

  constructor(kind, { name, mimeType, content }) {
    this.inline = kind === "image";
    this.extension = this.inline ? imageExtensions[mimeType.toLowerCase()] :
      name?.match(/\.(?=[a-z0-9]*[a-z])([a-z0-9]{1,12})$/i)?.[1].toLowerCase() ?? "bin";
    this.contentType = this.inline ? mimeType : "application/octet-stream";
    this.content = content;
    Object.freeze(this);
  }

  filename(address) { return `${address.key}.${this.extension}`; }
}
