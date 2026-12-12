import { Attachment } from "../domain/attachment.js";

const binaryFields = new Set(["dataUrl", "originalDataUrl", "previewDataUrl"]);

export function encodeBinaries(value, store) {
  return mapBinaries(value, (field, key) => {
    if (key === "content") return { bytes: store(field) };
    const content = Attachment.dataUrl(field);
    if (!content) return field;
    const { prefix, base64 } = content;
    return { prefix, bytes: store(base64) };
  });
}

export function decodeBinaries(value, load) {
  return mapBinaries(value, (field) => {
    if (field?.bytes === undefined) return field;
    return (field.prefix ?? "") + load(field.bytes);
  });
}

function mapBinaries(value, map) {
  if (Array.isArray(value)) return value.map((item) => mapBinaries(item, map));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, field]) => [key,
    binaryFields.has(key) || (key === "content" && typeof value.mimeType === "string") ? map(field, key) : mapBinaries(field, map)]));
}
