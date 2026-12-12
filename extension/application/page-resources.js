import { ResourceAddress } from "../domain/resource-address.js";
import { Resource } from "../domain/resource.js";
import { Attachment } from "../domain/attachment.js";

const owns = (localId, resource) => ({ kind: "owns", localId, resource });
const link = (kind, address) => ({ kind, target: address.snapshot() });
const entry = (kind, data, relations = []) => ({ kind, data, relations });

export class PageResources {
  #root;
  #resource;
  #directNote;
  #annotations;
  #slots;
  #counts = new Map();
  #used = new Set();
  #addresses = new Map();

  #recordAddress(id, address) {
    const previous = this.#addresses.get(id);
    if (previous && ResourceAddress.from(previous).key !== address.key) throw new Error("采集对象身份重复，不能分配到不同素材地址");
    this.#addresses.set(id, address.snapshot());
  }

  constructor({ id, title, url, viewport, annotations, screenshots, pages, strokes, layout, grouped = false }, slots = []) {
    this.#root = new ResourceAddress(id);
    this.#slots = new Map(slots);
    for (const [key, number] of slots) {
      const parent = JSON.parse(key)[0];
      this.#counts.set(parent, Math.max(this.#counts.get(parent) ?? 0, number));
    }
    const source = { title: title.slice(0, 120), url, viewport, ...(!pages && { ...(strokes?.length && { strokes }), ...(layout?.items.length && { layout }) }) };
    const primary = !grouped && !pages && annotations.length === 1 ? annotations[0] : null;
    this.#directNote = primary?.id;
    this.#annotations = new Map(annotations.map((note) => [note.id, new Set(note.resources.filter(({ target }) => !target).map(({ id }) => id))]));
    if (primary) {
      const comment = this.#comment(primary);
      this.#resource = this.#withSequences(entry("annotation", { ...comment.data, page: source },
        [...comment.relations, ...screenshots.map((screenshot) => this.#screenshot(screenshot))]), this.#root);
    } else {
      const comments = annotations.map((note) => owns(this.#commentAddress(note.id).localPath.at(-1), this.#comment(note)));
      this.#resource = this.#withSequences(entry("page-feedback", { ...source, ...(pages && { pages }) },
        [...comments, ...screenshots.map((screenshot) => this.#screenshot(screenshot))]), this.#root);
    }
  }

  #child(parent, ...identity) {
    const key = JSON.stringify([parent.key, ...identity]);
    this.#used.add(key);
    if (!this.#slots.has(key)) {
      const number = (this.#counts.get(parent.key) ?? 0) + 1;
      this.#slots.set(key, number);
      this.#counts.set(parent.key, number);
    }
    return parent.child(String(this.#slots.get(key)));
  }

  #withSequences(resource, address) {
    return { ...resource, lastChild: this.#counts.get(address.key) ?? 0, relations: resource.relations.map((edge) =>
      edge.kind === "owns" ? { ...edge, resource: this.#withSequences(edge.resource, address.child(edge.localId)) } : edge) };
  }

  #commentAddress(id) {
    const address = id === this.#directNote ? this.#root : this.#child(this.#root, "comment", id);
    this.#recordAddress(id, address);
    return address;
  }

  #materialAddress(address, noteId, id) {
    const child = this.#child(address, "material", noteId, id);
    this.#recordAddress(`${noteId}:${id}`, child);
    return child;
  }

  #note(note, address, anchor) {
    if (!note?.body.trim()) return [];
    const child = this.#child(address, "note", note.id);
    this.#recordAddress(note.id, child);
    return [owns(child.localPath.at(-1), entry("annotation", { body: note.body, ...(note.label && { label: note.label }) },
      [{ ...link("annotates", address), ...(anchor && { anchor }) }]))];
  }

  #image(address, data, review, originalDataUrl, relations = []) {
    const { marks = [], attachments = [], description } = review ?? {};
    const comments = marks.flatMap((mark) => mark.tool === "pin" ? this.#note({
      id: mark.resourceId, body: mark.comment, label: mark.id,
    }, address, { type: "image-point", ...mark.region }) : []);
    const descriptionEdges = this.#note(description, address);
    const attached = attachments.map(({ id, ...file }) => owns(this.#child(address, "file", id).localPath.at(-1), entry("file", Attachment.import(file))));
      const drawing = marks.map(({ comment, region, resourceId, ...mark }) =>
      resourceId && comment?.trim() ? { ...mark, annotation: this.#child(address, "note", resourceId).snapshot() } : mark);
    return entry("image", Attachment.import({ ...data, ...(review && { drawing, originalDataUrl }) }), [
      ...descriptionEdges, ...comments, ...attached, ...relations,
    ]);
  }

  #comment({ id, label, comment, resources, styleChanges, markers, point, pageIndex }) {
    const address = this.#commentAddress(id);
    const legacyEvidence = new Map();
    for (const evidence of resources.filter(({ evidenceFor }) => evidenceFor)) {
      if (evidence.kind !== "file" || evidence.mimeType !== "application/json" ||
          !resources.some(({ id, kind, target }) => id === evidence.evidenceFor && kind === "dom-element" && !target)) {
        throw new Error("诊断附件必须归属于页面目标");
      }
      const encoded = evidence.dataUrl?.slice(evidence.dataUrl.indexOf(",") + 1);
      try {
        legacyEvidence.set(evidence.evidenceFor, JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)))));
      } catch { throw new Error("无法读取旧版 React 诊断附件，请保留草稿并检查附件内容"); }
    }
    resources = resources.filter(({ evidenceFor }) => !evidenceFor).map((resource) => legacyEvidence.has(resource.id) ?
      { ...resource, diagnostic: resource.diagnostic ?? legacyEvidence.get(resource.id) } : resource);
    const materials = new Map(resources.filter(({ target }) => !target).map(({ id: handle }) =>
      [handle, this.#materialAddress(address, id, handle)]));
    const relations = resources.flatMap(({ id: handle, kind, target, note, imageReview, previewDataUrl, ...data }) => {
      if (target) return [link("references", ResourceAddress.from(target))];
      const child = materials.get(handle);
      const notes = this.#note(note, child);
      const resource = kind === "image" ? this.#image(child, {
        ...data, ...(previewDataUrl && { dataUrl: previewDataUrl, mimeType: "image/png" }),
      }, imageReview, data.dataUrl, notes) : entry(kind, kind === "file" ? Attachment.import(data) : data, notes);
      const targets = ["dom-element", "viewport-point"].includes(kind) ? [link("annotates", child)] : [];
      return [owns(child.localPath.at(-1), resource), ...targets];
    });
    const placements = markers.map(({ resourceId, ...marker }) => ({ ...marker,
      ...(materials.has(resourceId) && { target: materials.get(resourceId).snapshot() }) }));
    const body = comment.replace(/\[\.([1-9]\d*)\](?!\()/g, (token, handle) => materials.get(handle)?.mention ?? token);
    const styles = styleChanges?.flatMap(({ elementResourceId, ...change }) => materials.has(elementResourceId) ?
      [{ ...change, target: materials.get(elementResourceId).snapshot() }] : []);
    return entry("annotation", { body, label, feedbackId: id, styleChanges: styles, markers: placements, point, pageIndex }, relations);
  }

  #screenshot({ id, imageReview, previewDataUrl, pageIndex, capture: { viewport, captureRegion, annotations }, ...data }) {
    const pageMarkers = annotations.flatMap(({ id, label, markers }) => {
      const resources = this.#annotations.get(id);
      const address = resources && this.#commentAddress(id);
      return markers.filter(({ point }) => !captureRegion ||
        (point.x >= captureRegion.x && point.y >= captureRegion.y && point.x < captureRegion.x + captureRegion.width &&
          point.y < captureRegion.y + captureRegion.height)).map(({ point, resourceId }) => ({
        ...(address && { annotation: address.snapshot() }),
        label: address ? [address.rootId, ...address.localPath].join(".") : label,
        ...(resources?.has(resourceId) && { target: this.#materialAddress(address, id, resourceId).snapshot() }),
        point: { x: point.x - (captureRegion?.x ?? 0), y: point.y - (captureRegion?.y ?? 0) },
      }));
    });
    const address = this.#child(this.#root, "screenshot", id);
    this.#recordAddress(id, address);
    return owns(address.localPath.at(-1), this.#image(address, { ...data, dataUrl: previewDataUrl || data.dataUrl,
      viewport, pageIndex, ...(captureRegion && { captureRegion }), pageMarkers, captured: true,
    }, imageReview, data.dataUrl, this.#markerReferences(pageMarkers)));
  }

  #markerReferences(pageMarkers) {
    return [...new Map(pageMarkers.filter(({ annotation }) => annotation).map(({ annotation }) => {
      const address = ResourceAddress.from(annotation);
      return [address.key, link("references", address)];
    })).values()];
  }

  get rootId() { return this.#root.rootId; }
  get addresses() { return Object.fromEntries(this.#addresses); }
  get slots() {
    return [...this.#counts].map(([parent, number]) => [JSON.stringify([parent]), number])
      .concat([...this.#slots].filter(([key]) => this.#used.has(key)));
  }
  snapshot() { return new Resource(this.#resource).snapshot(); }
}
