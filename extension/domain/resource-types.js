import { annotation } from "./resource-types/annotation.js";
import { attachmentAnchors, attachmentTypes } from "./resource-types/attachments.js";
import { requireValue } from "./resource-types/contract.js";
import { webTypes } from "./resource-types/web.js";

export const resourceTypes = Object.freeze({ annotation, ...attachmentTypes, ...webTypes });

export function validateAnchor(anchor) {
  requireValue(anchor && Object.hasOwn(attachmentAnchors, anchor.type), "不支持该定位类型");
  return { type: anchor.type, ...attachmentAnchors[anchor.type](anchor) };
}

export const resourceKinds = Object.freeze(Object.fromEntries(Object.entries(resourceTypes)
  .map(([kind, type]) => [kind, type.label])));
