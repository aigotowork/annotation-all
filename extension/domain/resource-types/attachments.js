import { ResourceType, point, requireValue, text, title } from "./contract.js";
import { Attachment } from "../attachment.js";

function binary(data) {
  requireValue(Attachment.validBase64(data.content), "文件内容无效");
  text(data.mimeType, "文件类型", 255);
  if (data.name !== undefined) text(data.name, "文件名", 1024);
}

export const attachmentAnchors = {
  "image-point": point,
  "image-rect": (value) => {
    const origin = point(value);
    requireValue(Number.isFinite(value.width) && value.width > 0 && Number.isFinite(value.height) && value.height > 0,
      "图片选区尺寸无效");
    return { ...origin, width: value.width, height: value.height };
  },
  "file-lines": ({ start, end }) => {
    requireValue(Number.isSafeInteger(start) && start > 0 && Number.isSafeInteger(end) && end >= start, "文件行范围无效");
    return { start, end };
  },
};

export const attachmentTypes = {
  image: new ResourceType("图片", (data) => {
    binary(data);
    requireValue(/^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(data.mimeType), "图片类型无效");
    if (data.original !== undefined) {
      requireValue(/^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(data.original?.mimeType), "图片类型无效");
      binary(data.original);
    }
  }, ({ name, description, url }) => name || description || url, ["image-point", "image-rect"], "image",
    (data) => ({ name: data.name, pageIndex: data.pageIndex, attachment: new Attachment("image", data) })),
  file: new ResourceType("文件", binary, title, ["file-lines"], "file",
    (data) => ({ name: data.name, attachment: new Attachment("file", data) })),
};
