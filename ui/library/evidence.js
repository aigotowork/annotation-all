import { Attachment } from "../../extension/domain/attachment.js";
import { evidenceSize, validateEvidence } from "../../extension/domain/annotation-evidence.js";

export async function readAttachment(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const kind = /^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(file.type) ? "image" : "file";
  return { kind, data: Attachment.import({ name: file.name, mimeType: file.type, byteLength: file.size, dataUrl }) };
}

export async function appendEvidence(items, files) {
  validateEvidence(items.map(item => evidenceSize(item.data)), files.map(file => file.size));
  const additions = await Promise.all(files.map(async file => {
    const item = await readAttachment(file);
    if (item.kind === "image") {
      const image = new Image();
      image.src = `data:${item.data.mimeType};base64,${item.data.content}`;
      try { await image.decode(); }
      catch { throw new Error(`无法读取图片：${file.name}`); }
    }
    return item;
  }));
  return [...items, ...additions];
}
