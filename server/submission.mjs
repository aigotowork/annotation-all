import { createHash } from "node:crypto";
import { ResourceAddress } from "../extension/domain/resource-address.js";
import { Resource } from "../extension/domain/resource.js";
import { ResourceMarkdown } from "../extension/application/resource-markdown.js";
import { Attachment } from "../extension/domain/attachment.js";
import { ApplicationIdentity } from "../extension/domain/application-identity.js";

export class SubmissionError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class Submission {
  static fromAgentReview(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new SubmissionError(400, "INVALID_SUBMISSION", "请提供有效的 JSON 审查反馈对象");
    }
    const url = typeof payload.url === "string" ? payload.url.trim() : "";
    let parsedUrl;
    try { parsedUrl = new URL(url); } catch { parsedUrl = null; }
    if (!parsedUrl || !["http:", "https:"].includes(parsedUrl.protocol)) {
      throw new SubmissionError(400, "INVALID_SUBMISSION", "请提供有效的 http(s) 目标页面 url");
    }
    const title = typeof payload.title === "string" && payload.title.trim()
      ? payload.title.trim().slice(0, 120)
      : parsedUrl.host;
    const viewport = payload.viewport && Number.isFinite(payload.viewport.width) && Number.isFinite(payload.viewport.height)
      ? { width: Math.round(payload.viewport.width), height: Math.round(payload.viewport.height) }
      : { width: 1440, height: 900 };
    let appinfo = null;
    if (payload.appinfo !== undefined && payload.appinfo !== null) {
      try { appinfo = ApplicationIdentity.from(payload.appinfo)?.snapshot() ?? null; }
      catch (error) { throw new SubmissionError(400, "INVALID_SUBMISSION", error.message); }
    }
    const rawAnnotations = Array.isArray(payload.annotations) ? payload.annotations : [];
    if (rawAnnotations.length === 0 || rawAnnotations.length > 30) {
      throw new SubmissionError(400, "INVALID_SUBMISSION", "annotations 必须包含 1 到 30 条反馈");
    }
    const rawImages = Array.isArray(payload.images) ? payload.images : [];
    if (rawImages.length > 10) {
      throw new SubmissionError(400, "INVALID_SUBMISSION", "images 最多附带 10 张截图");
    }

    const relations = [];
    let seq = 0;
    const imageIds = [];
    for (const img of rawImages) {
      if (!img || typeof img !== "object") throw new SubmissionError(400, "INVALID_SUBMISSION", "图片项格式无效");
      const mimeType = typeof img.mimeType === "string" ? img.mimeType.trim().toLowerCase() : "image/png";
      const content = typeof img.base64 === "string" ? img.base64.replace(/^data:[^;]+;base64,/, "").trim() : "";
      if (!/^image\/(png|jpeg|webp|gif|avif|bmp)$/.test(mimeType) || !Attachment.validBase64(content)) {
        throw new SubmissionError(400, "INVALID_SUBMISSION", "截图必须提供合法的 mimeType 与 base64 内容");
      }
      const bytes = Buffer.from(content, "base64");
      if (bytes.length === 0 || bytes.length > 5 * 1024 * 1024) {
        throw new SubmissionError(400, "INVALID_SUBMISSION", "单张截图大小需在 1 B 到 5 MiB 之间");
      }
      const localId = String(++seq);
      imageIds.push(localId);
      relations.push({
        kind: "owns",
        localId,
        resource: {
          kind: "image",
          data: {
            name: typeof img.name === "string" && img.name.trim() ? img.name.trim().slice(0, 180) : `review-${imageIds.length}.png`,
            mimeType,
            content,
            byteLength: bytes.length,
          },
        },
      });
    }

    const targetIds = [];
    for (const item of rawAnnotations) {
      const target = item?.target;
      if (target && typeof target === "object" && typeof target.selector === "string" && target.selector.trim()) {
        const localId = String(++seq);
        const selector = target.selector.trim().slice(0, 500);
        const tag = typeof target.tag === "string" && target.tag.trim() ? target.tag.trim().slice(0, 64) : "ELEMENT";
        const observed = {
          tag,
          ...(typeof target.textExcerpt === "string" && target.textExcerpt.trim() ? { textExcerpt: target.textExcerpt.trim().slice(0, 240) } : {}),
          ...(typeof target.accessibleName === "string" && target.accessibleName.trim() ? { accessibleName: target.accessibleName.trim().slice(0, 240) } : {}),
          ...(target.rect && Number.isFinite(target.rect.x) && Number.isFinite(target.rect.y) ? { rect: target.rect } : {}),
        };
        let component;
        if (target.component && typeof target.component === "object" && Array.isArray(target.component.componentPath)) {
          const componentPath = target.component.componentPath
            .filter((name) => typeof name === "string" && name.trim())
            .map((name) => name.trim().slice(0, 120))
            .slice(0, 60);
          const name = typeof target.component.name === "string" && target.component.name.trim()
            ? target.component.name.trim().slice(0, 120)
            : componentPath.at(-1);
          if (name && componentPath.length > 0) {
            const source = typeof target.component.source === "string" && target.component.source.trim()
              ? target.component.source.trim().slice(0, 1024)
              : null;
            component = { name, source, componentPath };
          }
        }
        const details = target.details && typeof target.details === "object" && Array.isArray(target.details.classes) &&
          target.details.attributes && typeof target.details.attributes === "object" &&
          target.details.computedStyle && typeof target.details.computedStyle === "object" &&
          target.details.properties && typeof target.details.properties === "object"
          ? target.details
          : undefined;
        const diagnostic = target.diagnostic && typeof target.diagnostic === "object" &&
          target.diagnostic.version === 1 && Array.isArray(target.diagnostic.nodes)
          ? target.diagnostic
          : undefined;
        relations.push({
          kind: "owns",
          localId,
          resource: {
            kind: "dom-element",
            data: {
              url,
              locators: [{ strategy: "css", value: selector }],
              observed,
              ...(component ? { component } : {}),
              ...(details ? { details } : {}),
              ...(diagnostic ? { diagnostic } : {}),
            },
          },
        });
        targetIds.push(localId);
      } else {
        targetIds.push(null);
      }
    }

    const annotationSpecs = rawAnnotations.map((item, idx) => {
      const body = typeof item?.body === "string" ? item.body.trim() : "";
      if (!body) throw new SubmissionError(400, "INVALID_SUBMISSION", `第 ${idx + 1} 条反馈缺少 body 内容`);
      const noteTitle = typeof item.title === "string" && item.title.trim() ? item.title.trim().slice(0, 120) : undefined;
      const priority = ["high", "medium", "low"].includes(item.priority) ? item.priority : undefined;
      const feedbackId = typeof item.feedbackId === "string" && item.feedbackId.trim()
        ? item.feedbackId.trim().slice(0, 128)
        : `review-${idx + 1}`;
      return { body, noteTitle, priority, feedbackId, targetLocalId: targetIds[idx], imageIndex: item.imageIndex };
    });

    return {
      url,
      title,
      viewport,
      appinfo,
      buildResource(rootId) {
        const builtRelations = [...relations];
        let nextSeq = seq;
        for (const spec of annotationSpecs) {
          const localId = String(++nextSeq);
          const noteRelations = [];
          if (spec.targetLocalId) {
            noteRelations.push({ kind: "annotates", target: { rootId, localPath: [spec.targetLocalId] } });
          } else if (Number.isInteger(spec.imageIndex) && imageIds[spec.imageIndex]) {
            noteRelations.push({ kind: "annotates", target: { rootId, localPath: [imageIds[spec.imageIndex]] } });
          }
          builtRelations.push({
            kind: "owns",
            localId,
            resource: {
              kind: "annotation",
              data: {
                body: spec.body,
                feedbackId: spec.feedbackId,
                ...(spec.noteTitle ? { title: spec.noteTitle } : {}),
                ...(spec.priority ? { priority: spec.priority } : {}),
              },
              relations: noteRelations,
            },
          });
        }
        return {
          kind: "page-feedback",
          data: { title, url, viewport, ...(appinfo ? { appinfo } : {}) },
          relations: builtRelations,
          lastChild: nextSeq,
        };
      },
    };
  }

  static preview(value, root) {
    const { markdown, attachments, feedback } = Submission.publish(value, root);
    return { markdown, attachments: attachments.map(({ name, size }) => ({ name, size })), feedback };
  }

  static publish({ id, rootId, stamp, react, images, appinfo: submittedIdentity }, root, store) {
    const resources = [];
    const attachments = [];
    const feedback = [];
    const feedbackIds = new Set();
    const visit = (address, node) => {
      const { kind, data, relations } = Resource.view(new Resource(node));
      if (Attachment.supports(kind)) {
        if (!images) return false;
        const attachment = new Attachment(kind, data);
        const bytes = Buffer.from(attachment.content, "base64");
        const hash = createHash("sha256").update(bytes).digest("hex");
        store?.(hash, bytes);
        attachments.push({
          hash,
          address: address.snapshot(),
          name: data.name || attachment.filename(address),
          mimeType: data.mimeType,
          size: bytes.length,
        });
      }
      const { content, original, ...metadata } = data;
      if (kind === "dom-element" && !react) delete metadata.diagnostic;
      const entry = { address: address.snapshot(), kind, data: metadata, relations: [] };
      resources.push(entry);
      if (kind === "annotation") {
        if (!metadata.feedbackId?.trim() || feedbackIds.has(metadata.feedbackId)) {
          metadata.feedbackId = `annotation:${address.key}`;
          while (feedbackIds.has(metadata.feedbackId)) metadata.feedbackId += ":";
        }
        feedbackIds.add(metadata.feedbackId);
        feedback.push({ id: metadata.feedbackId, address: entry.address });
      }
      for (const edge of node.relations) {
        if (edge.kind === "owns" && visit(address.child(edge.localId), edge.resource)) {
          entry.relations.push({ kind: "owns", localId: edge.localId });
        }
      }
      entry.relations.push(...relations.filter(({ kind }) => kind === "annotates"));
      return true;
    };
    const address = new ResourceAddress(rootId);
    visit(address, root);
    const allowed = new Set(resources.map(({ address }) => ResourceAddress.from(address).key));
    for (const entry of resources) {
      entry.relations = entry.relations.filter(({ kind, target }) =>
        kind === "owns" || allowed.has(ResourceAddress.from(target).key));
    }
    const appinfo = ApplicationIdentity.from(submittedIdentity)?.snapshot() ?? null;
    return {
      id,
      stamp,
      rootId,
      appinfo,
      sharing: { images, react },
      createdAt: new Date().toISOString(),
      feedback,
      attachments,
      resources,
      markdown: new ResourceMarkdown(address, resources, null, { published: true }).render(),
    };
  }
}
