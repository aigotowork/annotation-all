import { ResourceAddress } from "./domain/resource-address.js";
import { ResourceLibrary } from "./application/resource-library.js";
import { IndexedDbResourceRepository } from "./infrastructure/resource-repository.js";
import { inProcessLibraryTransport } from "./application/library-client.js";
import { dispatchLibrary, LibraryCallError, libraryCommand } from "./application/library-contract.js";
import { httpLibraryTransport } from "./infrastructure/server-library.js";
import { LibraryWrites } from "./infrastructure/library-writes.js";
import { LibraryReplica } from "./infrastructure/library-replica.js";
import { RootNumbers } from "./application/root-numbers.js";
import { SiteActivation } from "./application/site-activation.js";

const resourceRepository = new IndexedDbResourceRepository();
const replica = new LibraryReplica(resourceRepository);
const localLibrary = new ResourceLibrary(replica, RootNumbers.local);
const localTransport = inProcessLibraryTransport(localLibrary);
const writes = new LibraryWrites(resourceRepository);

function localWrite(call, command, key) {
  return replica.transact("readwrite", async (records) => {
    const receipt = `library-receipt:${key}`;
    const saved = await records.setting(receipt);
    if (saved) return saved.value;
    const scoped = new ResourceLibrary({ transact: (_mode, operation) => operation(records) }, RootNumbers.local);
    const value = await dispatchLibrary(scoped, call, command);
    await records.setting(receipt, { value });
    return value;
  });
}
const storageReady = chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" });
const opening = new Set();
const draftReaders = new Map();
chrome.tabs.onRemoved.addListener((id) => draftReaders.delete(id));
chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (change.status === "complete" && /^https?:/.test(tab.url ?? "")) void sites.open(tabId, tab.url);
});
const syncAlarm = "annotation-library-sync";
let syncTimer;
const settingsKeyMap = {
  autoSubmit: "annotationAutoSubmit",
  includeImages: "annotationIncludeImages",
  includeReact: "annotationIncludeReact",
  confirmBeforeSend: "annotationConfirmBeforeSend",
};
const settingsStorageKeys = Object.values(settingsKeyMap);

function settingsFromStorage({
  annotationAutoSubmit = false,
  annotationIncludeImages = true,
  annotationIncludeReact = true,
  annotationConfirmBeforeSend = false,
} = {}) {
  return {
    autoSubmit: annotationAutoSubmit,
    includeImages: annotationIncludeImages,
    includeReact: annotationIncludeReact,
    confirmBeforeSend: annotationConfirmBeforeSend,
  };
}

async function readSettings() {
  await storageReady;
  return settingsFromStorage(await chrome.storage.local.get(settingsStorageKeys));
}

function buildServerOrigin(host = "127.0.0.1", port = 4400) {
  const cleanHost = typeof host === "string" && host.trim() ? host.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "") : "127.0.0.1";
  return `http://${cleanHost}:${port}`;
}

async function serverOrigin() {
  await storageReady;
  const { annotationServerHost = "127.0.0.1", annotationServerPort = 4400 } = await chrome.storage.local.get([
    "annotationServerHost", "annotationServerPort",
  ]);
  return buildServerOrigin(annotationServerHost, annotationServerPort);
}

async function synchronize(origin) {
  const transport = httpLibraryTransport({ endpoint: `${origin}/api/v1/library`, timeout: 2500 });
  const target = `server:${origin}`;
  return replica.synchronize(transport, async () => {
    if (await writes.pending(target)) {
      try {
        const receipt = await writes.execute(target, transport, null, { recover: true });
        if (receipt) await writes.acknowledge(target, receipt.key);
      } catch (error) {
        if (await writes.pending(target)) throw error;
      }
    }
  }).catch(() => false);
}

async function scheduleSync() {
  if (chrome.alarms?.onAlarm) {
    if (!await chrome.alarms.get(syncAlarm)) await chrome.alarms.create(syncAlarm, { periodInMinutes: 0.5 });
  } else {
    syncTimer ??= setInterval(() => void serverOrigin().then(synchronize), 30_000);
  }
}

async function resumeSync() {
  await scheduleSync();
  await synchronize(await serverOrigin());
}

chrome.runtime.onInstalled?.addListener(() => void scheduleSync());
chrome.runtime.onStartup?.addListener(() => void resumeSync());
chrome.alarms?.onAlarm?.addListener(({ name }) => {
  if (name === syncAlarm) void serverOrigin().then(synchronize);
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.annotationServerPort || changes.annotationServerHost)) void resumeSync();
  if (area === "local" && settingsStorageKeys.some((key) => key in changes)) {
    void readSettings().then((settings) => {
      for (const [tabId, documentId] of draftReaders) {
        void chrome.tabs.sendMessage(tabId, { type: "annotation.settings", settings }, { documentId }).catch(() => {});
        if (changes.annotationAutoSubmit) {
          void chrome.tabs.sendMessage(tabId,
            { type: "annotation.autoSubmit", enabled: settings.autoSubmit }, { documentId }).catch(() => {});
        }
      }
    });
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id || opening.has(tab.id)) return;
  if (!/^https?:/.test(tab.url ?? "")) {
    await chrome.action.setTitle({ tabId: tab.id, title: "此页面不支持标注" });
    return;
  }

  opening.add(tab.id);
  try {
    await injectAnnotation({ tabId: tab.id }, "toggle");
    await chrome.action.setTitle({ tabId: tab.id, title: "页面标注" });
  } catch (error) {
    console.warn("Opening page annotation failed", error);
    await chrome.action.setTitle({ tabId: tab.id, title: "无法在此页面开启标注" }).catch(() => {});
  } finally {
    opening.delete(tab.id);
  }
});

async function injectAnnotation(target, mode) {
  const { tabId } = target;
  const [installed] = await chrome.scripting.executeScript({ target, files: [
    "domain/random-id-runtime.js", "domain/annotation.js", "application/browser-session.js", "application/comment-references.js", "application/capture-region.js",
    "infrastructure/document-objects.js", "infrastructure/feedback-destinations.js", "ui-build/picker.js",
    "capture/react-inspection.js", "application/component-structure.js", "application/page-drawing.js", "ui-build/layout.js", "ui-build/overlay-chrome.js", "preview.js", "overlay-style.js", "image-editor.js", "annotator.js",
  ] });
  const documentTarget = { tabId, documentIds: [installed.documentId] };
  await chrome.scripting.executeScript({ target: documentTarget, world: "MAIN",
    files: ["domain/random-id-runtime.js", "infrastructure/document-objects.js", "capture/react-inspection.js", "page-api.js"] });
  if (mode === "toggle") {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, world: "MAIN",
      files: ["domain/random-id-runtime.js", "capture/react-inspection.js"] }).catch(() => {});
  }
  await chrome.scripting.executeScript({ target: documentTarget,
    func: mode === "activate" ? () => globalThis.annotationAllController.activate() : () => globalThis.annotationAllController.toggle() });
}

const sites = new SiteActivation(chrome, injectAnnotation, storageReady);

async function capture(sender) {
  const { tab, documentId, frameId } = sender;
  if (!tab?.id || !documentId || frameId !== 0 || !/^https?:/.test(sender.url ?? "")) {
    throw new Error("截图仅支持已启用标注的顶层网页");
  }

  async function verifyDocument() {
    const [active] = await chrome.tabs.query({ windowId: tab.windowId, active: true });
    if (active?.id !== tab.id || active.url !== sender.url) {
      throw new Error("标注页已切换，请返回该页后重试");
    }
    const state = await chrome.tabs.sendMessage(tab.id, { type: "annotation.captureState" }, { documentId });
    if (!state?.capturing || state.url !== sender.url) {
      throw new Error("标注文档已变化，请重试");
    }
  }

  let switchedTabs = false;
  function onActivated(event) {
    if (event.windowId === tab.windowId && event.tabId !== tab.id) switchedTabs = true;
  }

  chrome.tabs.onActivated.addListener(onActivated);
  try {
    await verifyDocument();
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
    await verifyDocument();
    if (switchedTabs) throw new Error("截图期间切换了标签页，请重试");
    return dataUrl;
  } finally {
    chrome.tabs.onActivated.removeListener(onActivated);
  }
}

async function libraryOperation(message, sender) {
  const libraryPage = sender.url?.split("#")[0] === chrome.runtime.getURL("library/index.html");
  const optionsPage = sender.url?.split("#")[0] === chrome.runtime.getURL("options.html");
  if (!libraryPage && !optionsPage && (sender.frameId !== 0 || !sender.documentId || !/^https?:/.test(sender.url ?? ""))) {
    throw new Error("素材库不可用");
  }
  if (message.action === "kinds") return localLibrary.kinds;
  await storageReady;
  const stored = await chrome.storage.local.get([
    "annotationServerHost", "annotationServerPort", "annotationLibrarySelection", ...settingsStorageKeys,
  ]);
  const { annotationServerHost = "127.0.0.1", annotationServerPort = 4400, annotationLibrarySelection = "default" } = stored;
  const settings = settingsFromStorage(stored);
  if (message.action === "connect") return annotationLibrarySelection;
  if (message.selection !== annotationLibrarySelection) {
    throw new LibraryCallError("LIBRARY_CHANGED", "素材库设置已变化，请重新打开素材库或标注会话");
  }
  if (message.action === "settings") return settings;
  if (message.action === "updateSettings") {
    const patch = message.patch ?? {};
    const update = {};
    for (const [field, storageKey] of Object.entries(settingsKeyMap)) {
      if (typeof patch[field] === "boolean") update[storageKey] = patch[field];
    }
    if (Object.keys(update).length) await chrome.storage.local.set(update);
    return { ...settings, ...Object.fromEntries(Object.entries(settingsKeyMap).filter(([field]) => typeof patch[field] === "boolean").map(([field]) => [field, patch[field]])) };
  }
  const server = buildServerOrigin(annotationServerHost, annotationServerPort);
  const sync = () => synchronize(server);
  async function prepareNumbers() {
    const hasNumbers = await resourceRepository.transact("readonly", async (records) => (await records.setting("root-ranges"))?.length);
    if (!hasNumbers) await sync();
  }
  if (message.action === "format") {
    const address = ResourceAddress.from(message.address);
    await sync();
    return localLibrary.format(address, server);
  }
  if (!libraryPage && message.action === "pageDraft") {
    await prepareNumbers();
    if (sender.tab?.id) draftReaders.set(sender.tab.id, sender.documentId);
    const [declaration] = sender.tab?.id ? await chrome.scripting.executeScript({
      target: { tabId: sender.tab.id, documentIds: [sender.documentId] }, world: "MAIN", func: () => window.appinfo ?? null,
    }) : [{ result: null }];
    return localLibrary.pageDraft(sender.url, declaration.result);
  }
  if (!libraryPage && message.page?.url === sender.url) {
    if (message.action === "formatPageDraft") {
      return dispatchLibrary(localLibrary, { operation: "formatPageDraft", args: [message.id, message.version ?? null, message.page] });
    }
    if (message.action === "copyPageDraft") {
      if (!await sync()) {
        if (await replica.isBound()) throw new LibraryCallError("TRANSPORT_UNAVAILABLE", "资源上传失败，未完成复制：无法连接本机素材库服务");
        const markdown = await dispatchLibrary(localLibrary, { operation: "formatPageDraft", args: [message.id, message.version ?? null, message.page] });
        return { markdown, local: true };
      }
      await prepareNumbers();
      const published = await dispatchLibrary(localLibrary, { operation: "publishPageDraft", args: [message.id, message.version ?? null, message.page] });
      const synced = await sync();
      const pending = await replica.isPending(published.address.rootId);
      if (!synced || pending) throw new LibraryCallError("TRANSPORT_UNAVAILABLE", "资源上传失败，未完成复制：资源尚未同步到本机服务");
      return localLibrary.format(ResourceAddress.from(published.address), server);
    }
    if (message.action === "updatePageDraft") {
      const view = await dispatchLibrary(localLibrary, { operation: "updatePageDraft", args: [message.id, message.version ?? null, message.page] });
      for (const [tabId, documentId] of draftReaders) {
        if (tabId === sender.tab?.id) continue;
        void chrome.tabs.sendMessage(tabId, { type: "annotation.draftSubmitted" }, { documentId }).catch(() => {
          if (draftReaders.get(tabId) === documentId) draftReaders.delete(tabId);
        });
      }
      return view;
    }
    if (message.action === "submitPageDraft") {
      const call = { operation: "submitPageDraft", args: [message.id, message.version ?? null, message.page] };
      const sharing = message.sharing ?? (settings.autoSubmit ? { react: settings.includeReact, images: settings.includeImages } : undefined);
      if (sharing !== undefined) call.args.push(sharing);
      if (message.review) {
        call.args[3] = sharing ?? null;
        call.args[4] = message.review;
      }
      await prepareNumbers();
      const [declaration] = sender.tab?.id ? await chrome.scripting.executeScript({
        target: { tabId: sender.tab.id, documentIds: [sender.documentId] }, world: "MAIN", func: () => window.appinfo ?? null,
      }) : [{ result: null }];
      call.args[5] = declaration.result;
      libraryCommand(call);
      const receipt = await writes.execute("local", localWrite, call, { draftId: message.id });
      for (const [tabId, documentId] of draftReaders) {
        if (receipt.value.draft.id === message.id) break;
        if (tabId === sender.tab?.id) continue;
        void chrome.tabs.sendMessage(tabId, { type: "annotation.draftSubmitted" }, { documentId }).catch(() => {
          if (draftReaders.get(tabId) === documentId) draftReaders.delete(tabId);
        });
      }
      void sync();
      return receipt;
    }
  }
  if (message.action === "openLibrary") {
    const synced = await sync();
    const address = message.address && ResourceAddress.from(message.address);
    const fragment = address ? "#" + address.key : "";
    const available = synced && !(address ? await replica.isPending(address.rootId) : (await replica.status()).pending);
    await chrome.tabs.create({ url: (available ? `${server}/library/` : chrome.runtime.getURL("library/index.html")) + fragment });
    return true;
  }
  if (libraryPage && message.action === "syncStatus") {
    if (message.retry) await sync();
    return replica.status();
  }
  if ((libraryPage || optionsPage) && message.action === "resetLocalReplica") {
    await replica.reset();
    await sync();
    return replica.status();
  }
  if (message.action === "acknowledgeWrite") return writes.acknowledge("local", message.key);
  if (libraryPage && message.action === "pendingWrite") return writes.pending("local");
  if (libraryPage && message.action === "recoverWrite") {
    const receipt = await writes.execute("local", localWrite, null, { recover: true });
    void sync();
    return receipt;
  }
  if (message.action === "call") {
    const command = libraryCommand(message.call);
    if ((libraryPage || command.annotationRead) && !["replicaIdentity", "replicaState", "reserveRootNumbers", "applyReplicaChange",
      "pageDraft", "updatePageDraft", "formatPageDraft", "publishPageDraft", "submitPageDraft"].includes(message.call.operation)) {
      if (command.serverOnly) {
        if (!await sync() || await replica.isPending(message.call.args[0].rootId)) {
          throw new LibraryCallError("TRANSPORT_UNAVAILABLE", "素材尚未同步到本机服务，无法确认 Agent 交付状态");
        }
        return httpLibraryTransport({ endpoint: `${server}/api/v1/library` })(message.call, command);
      }
      if (command.recoverable) {
        if (["publish", "promote"].includes(message.call.operation)) await prepareNumbers();
        const receipt = await writes.execute("local", localWrite, message.call);
        void sync();
        return receipt;
      }
      if (message.call.operation === "search") await sync();
      return localTransport(message.call, command);
    }
  }
  throw new LibraryCallError("FORBIDDEN", "请在素材库中执行此操作");
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (message?.type === "annotation.library" || message?.type === "annotation.sites") {
    const operation = message.type === "annotation.library" ? libraryOperation(message, sender)
      : sender.frameId === 0 && sender.url?.split("#")[0] === chrome.runtime.getURL("options.html")
        ? sites.request(message.action, message.origin)
        : Promise.reject(new LibraryCallError("FORBIDDEN", "请在扩展设置中管理网站"));
    operation.then((value) => reply({ ok: true, value }), (error) => reply({ error: error.message, code: error.code }));
    return true;
  }
  if (message?.type !== "annotation.capture") return false;
  capture(sender).then(
    (dataUrl) => reply({ dataUrl }),
    (error) => reply({ error: error.message }),
  );
  return true;
});

void scheduleSync();
