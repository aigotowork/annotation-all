import { ResourceAddress } from "../domain/resource-address.js";

export class LibraryCallError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const text = (value) => typeof value === "string";
const key = (value) => text(value) && value.length > 0;
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const optional = (validate) => (value) => value === undefined || validate(value);
const query = (value) => record(value) && optional(text)(value.text) && optional(text)(value.kind);
const address = (value) => Boolean(ResourceAddress.from(value));
const rootId = (value) => Boolean(new ResourceAddress(value));
const replicaId = (value) => text(value) && /^[A-Za-z0-9]{12}$/.test(value);
const sharing = (value) => record(value) && typeof value.react === "boolean" && typeof value.images === "boolean";
const taskDecision = value => record(value) && Number.isSafeInteger(value.round) && value.round > 0 &&
  ["resolve", "continue", "retry", "dispatch", "reset_session", "resolve_item", "reopen_item"].includes(value.action) &&
  (value.action !== "continue" || (text(value.note) && value.note.trim().length > 0 && value.note.length <= 10000)) &&
  (!["resolve_item", "reopen_item"].includes(value.action) || (text(value.feedbackId) && value.feedbackId.trim().length > 0));
const submission = (value) => sharing(value) && replicaId(value.id) && rootId(value.rootId) && key(value.stamp) && optional(appinfo)(value.appinfo);
const replicaChange = (value) => record(value) && replicaId(value.replicaId) && Array.isArray(value.roots) && value.roots.length > 0 &&
  value.roots.every((root) => record(root) && rootId(root.rootId) && optional(key)(root.base) &&
    (root.resource === null ? root.stamp === undefined : record(root.resource) && key(root.stamp))) &&
  optional(rootId)(value.latestPage) && optional(submission)(value.submission);
const appinfo = (value) => value === null || (record(value) && value.schemaVersion === 1 && key(value.appId) && text(value.displayName) &&
  optional(text)(value.projectId));
const pageSnapshot = (value) => record(value) && text(value.title) && key(value.url) && record(value.viewport) && optional(appinfo)(value.appinfo) &&
  Array.isArray(value.annotations) && Array.isArray(value.screenshots);
const self = ({ address }, args) => [address, ...args];
const versioned = ({ address, stamp }, args) => [address, stamp, ...args];
const draft = ({ key }, args) => [key, ...args];

function method(wireName, inputs, {
  bind = (_object, args) => args, write = false, recoverable = write, observed = false, service = wireName, annotationRead = false, serverOnly = false,
} = {}) {
  return Object.freeze({ wireName, inputs: Object.freeze(inputs), bind, write, recoverable, observed, service, annotationRead, serverOnly });
}

export const libraryContract = Object.freeze({
  library: Object.freeze({
    search: method("search", [optional(query)], { annotationRead: true }),
    publish: method("publish", [record, optional(key)], { write: true, observed: true }),
    latestPage: method("latestPage", []),
    replicaState: method("replicaState", []),
    replicaIdentity: method("replicaIdentity", [(value) => value === "numeric"]),
    reserveRootNumbers: method("reserveRootNumbers", [replicaId], { write: true }),
    applyReplicaChange: method("applyReplicaChange", [replicaChange], { write: true }),
  }),
  resource: Object.freeze({
    browse: method("browse", [address], { bind: self, annotationRead: true }),
    open: method("open", [address], { bind: self, observed: true }),
    export: method("export", [address], { bind: self }),
    format: method("format", [address], { bind: self }),
  }),
  observed: Object.freeze({
    previewSubmission: method("previewSubmission", [address, key, sharing], { bind: versioned, serverOnly: true }),
    submit: method("submit", [address, key, sharing], { bind: versioned, serverOnly: true, write: true, recoverable: false }),
    delivery: method("delivery", [address, key], { bind: versioned, serverOnly: true }),
    agentTaskDecision: method("agentTaskDecision", [address, key, taskDecision], { bind: versioned, serverOnly: true, write: true, recoverable: false }),
    save: method("save", [address, record, key], {
      bind: ({ address, stamp }, [view]) => [address, view, stamp], write: true, observed: true,
    }),
    addComment: method("addComment", [address, record, key, optional(key)], {
      bind: ({ address, stamp }, [resource, draftKey]) => [address, resource, stamp, draftKey], write: true, observed: true,
    }),
    moveTo: method("move", [address, address, key, key], {
      bind: ({ address, stamp, observe }, [target]) => {
        const destination = observe(target);
        return [address, destination.address, stamp, destination.stamp];
      },
      write: true, observed: true,
    }),
    promote: method("promote", [address, key], { bind: versioned, write: true, observed: true }),
    remove: method("remove", [address, key], { bind: versioned, write: true }),
  }),
  draft: Object.freeze({
    load: method("loadDraft", [key], { bind: draft, service: "draft" }),
    save: method("saveDraft", [key, (value) => value !== undefined], { bind: draft, service: "draft", write: true, recoverable: false }),
  }),
  pageDraft: Object.freeze({
    load: method("pageDraft", [], { write: true, recoverable: false }),
    update: method("updatePageDraft", [key, (value) => value === null || key(value), pageSnapshot], { write: true, recoverable: false }),
    format: method("formatPageDraft", [key, (value) => value === null || key(value), pageSnapshot]),
    publish: method("publishPageDraft", [key, (value) => value === null || key(value), pageSnapshot], { write: true }),
    submit: method("submitPageDraft", [key, (value) => value === null || key(value), pageSnapshot, (value) => value === null || optional(sharing)(value),
      optional((value) => Array.isArray(value) && value.every((pair) => Array.isArray(pair) && pair.length === 2 && pair.every(key))), optional(appinfo)], { write: true }),
  }),
});

const byWireName = new Map(Object.values(libraryContract).flatMap((methods) =>
  Object.values(methods).map((command) => [command.wireName, command])));

export function libraryCommand(call) {
  const { operation, args } = call ?? {};
  const command = byWireName.get(operation);
  if (!command || !Array.isArray(args) || args.length > command.inputs.length) {
    throw new LibraryCallError("BAD_REQUEST", "未知操作或参数数量不正确");
  }
  for (const [index, validate] of command.inputs.entries()) {
    try { if (validate(args[index])) continue; }
    catch { /* Value objects validate their own shape. */ }
    throw new LibraryCallError("BAD_REQUEST", `素材库操作 ${operation} 的第 ${index + 1} 个参数无效`);
  }
  return command;
}

export async function dispatchLibrary(library, call, command = libraryCommand(call)) {
  try { return (await library[command.service](...call.args)) ?? null; }
  catch (error) {
    if (error.code || error instanceof DOMException) throw error;
    throw new LibraryCallError("INVALID_RESOURCE", error.message);
  }
}
