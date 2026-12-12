import { Attachment } from "./attachment.js";
import { resourceTypes } from "./resource-types.js";

const MiB = 1024 * 1024;

export function evidenceSize({ content }) {
  return Math.floor(content.replace(/=+$/, "").length * 3 / 4);
}

export function validateEvidence(existing, sizes) {
  if (!sizes.length) return;
  if (existing.length + sizes.length > 5) throw new Error("每条批注最多添加 5 个附件");
  if (sizes.some(size => !size)) throw new Error("不能添加空文件");
  if (sizes.some(size => size > 2 * MiB)) throw new Error("单个附件不能超过 2 MiB");
  if ([...existing, ...sizes].reduce((sum, size) => sum + size, 0) > 6 * MiB) throw new Error("附件合计不能超过 6 MiB");
}

export function isEvidence({ kind }) {
  return Attachment.supports(kind);
}

// Existing items are identities, never replacement snapshots. Only new leaves carry bytes.
export function applyEvidence({ kind, relations, lastChild }, evidence) {
  if (kind !== "annotation" || !Array.isArray(evidence)) throw new Error("批注附件列表无效");
  const slot = edge => edge.kind === "owns" && isEvidence(edge.resource);
  const saved = new Map(relations.filter(slot).map(edge => [edge.localId, edge]));
  const retained = [], added = [];
  const ordered = evidence.map(item => {
    if (item.localId !== undefined) {
      const edge = saved.get(item.localId);
      if (!edge || item.data || item.kind) throw new Error("已有附件编号无效或重复");
      saved.delete(item.localId);
      retained.push(evidenceSize(edge.resource.data));
      return edge;
    }
    const { kind, data } = item;
    if (!isEvidence(item) || data.original || item.relations) throw new Error("只能添加图片或文件");
    resourceTypes[kind].validate(data);
    const byteLength = evidenceSize(data);
    added.push(byteLength);
    return { kind: "owns", localId: String(++lastChild), resource: { kind, data: { ...data, byteLength }, relations: [] } };
  });
  validateEvidence(retained, added);
  for (const { resource } of saved.values()) {
    if (resource.relations.length) throw new Error("附件仍有关联素材，请先处理关联");
  }
  let index = 0;
  const result = [];
  for (const edge of relations) {
    if (!slot(edge)) result.push(edge);
    else if (index < ordered.length) result.push(ordered[index++]);
  }
  return { relations: result.concat(ordered.slice(index)), lastChild };
}
