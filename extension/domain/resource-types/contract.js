export class ResourceType {
  constructor(label, validate, summary, anchors = [], preview = null, format = () => ({})) {
    Object.assign(this, { label, validate, summary, anchors: Object.freeze(anchors), preview,
      format });
    Object.freeze(this);
  }
}

export function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

export function text(value, label, max = 16000) {
  requireValue(typeof value === "string" && value.length <= max, label + "无效");
}

export function point(value) {
  requireValue(Number.isFinite(value?.x) && Number.isFinite(value?.y), "定位坐标无效");
  return { x: value.x, y: value.y };
}

export const title = ({ name, url }) => name || url;
