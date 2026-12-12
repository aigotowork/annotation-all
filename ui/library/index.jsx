import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserLibrary } from "../../extension/infrastructure/browser-library.js";
import { WebLibrary } from "../../extension/infrastructure/web-library.js";
import { Action, addressKey, Catalog, createCatalogCache, entryLabel } from "../catalog.jsx";
import { copyTextToClipboard } from "./clipboard.js";
import { downloadLatest } from "./download.js";
import { ResourceEditor } from "./editor.jsx";
import { WorkspaceLayout, ReviewControl, useReviewQueue } from "./layouts/workspace.jsx";
import { Plus, Ellipsis, Download, FileUp, Component } from "lucide-react";
import { LibraryWorkspace, locationAddress } from "./workspace.js";
import { designSystemCss, designSystemStyleIds, IconButton, IconCopyAnimated } from "../design-system/index.ts";
import catalogStyles from "../catalog.css" with { type: "text" };
import stylesheet from "./workspace.css" with { type: "text" };
import deliveryStyles from "./delivery.css" with { type: "text" };

const THEME_STORAGE_KEY = "annotation-all:library-theme";

function resolveInitialTheme() {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch {
    /* ignore storage errors */
  }
  return window.matchMedia?.("(prefers-color-scheme: light)")?.matches ? "light" : "dark";
}

function LibraryPage({ workspace, isExtension, hostElement }) {
  const queue = useReviewQueue(true);
  const menu = useRef(null);
  const [editor, setEditor] = useState(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState(null);
  const [pendingWrite, setPendingWrite] = useState(false);
  const [sync, setSync] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);
  const [markdownPreview, setMarkdownPreview] = useState(null);
  const [theme, setTheme] = useState(resolveInitialTheme);
  const active = useRef(false);
  const fileInput = useRef(null);
  const deferredNavigation = useRef(null);
  const copiedTimer = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (hostElement) hostElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      /* ignore storage errors */
    }
  }, [theme, hostElement]);

  useEffect(() => () => {
    if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
  }, []);

  function markCopied(key) {
    setCopiedKey(key);
    if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopiedKey(null), 1800);
  }

  async function run(operation) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setStatus("");
    try { await operation(); }
    catch (error) { setStatus(error.message); }
    finally {
      const { connection } = workspace;
      try {
        const [pending, replication] = await Promise.all([connection.pendingWrite(), connection.syncStatus?.()]);
        setPendingWrite(Boolean(pending));
        setSync(replication);
      }
      catch { /* The action or catalog already reports connection failures. */ }
      active.current = false;
      setBusy(false);
      const pending = deferredNavigation.current;
      deferredNavigation.current = null;
      if (pending) pending();
    }
  }

  async function edit(selection, push = true) {
    const next = await workspace.edit(selection);
    const subject = selection.address ?? selection.owner;
    const fragment = subject ? `#${addressKey(subject)}` : "";
    if (push && !deferredNavigation.current && (location.hash !== fragment || !subject)) {
      history.pushState(subject ? null : { create: selection }, "", fragment || location.pathname);
    }
    setPicker(null);
    setMarkdownPreview(null);
    setEditor(next);
    if (next.hasDraft) setStatus(next.stale ? "素材已变化。草稿仍保留，可对照已保存内容后继续。" : "已恢复草稿");
  }

  useEffect(() => {
    function navigate() {
      const read = () => void run(async () => {
        const address = locationAddress();
        if (address || history.state?.create) return edit(address ? { address } : history.state.create, false);
        setEditor(null);
        if (matchMedia("(max-width: 780px)").matches) return;
        const rows = await workspace.cache.fetchQuery({ queryKey: ["catalog", "search", "", ""],
          queryFn: () => workspace.library.search({ text: "", kind: "" }) });
        const first = rows.find(row => row.kind === "page-feedback") ?? rows[0];
        if (first) await edit({ address: first.address }, false);
      });
      if (active.current) deferredNavigation.current = read;
      else read();
    }
    navigate();
    window.addEventListener("popstate", navigate);
    const timer = workspace.connection.syncStatus && window.setInterval(() => {
      void workspace.connection.syncStatus().then(setSync, () => {});
    }, 5000);
    return () => {
      window.removeEventListener("popstate", navigate);
      if (timer) window.clearInterval(timer);
    };
  }, [workspace]);

  function update(resource, targets = editor.targets) {
    setStatus("");
    const next = { ...editor, resource, targets, hasDraft: true };
    setEditor(next);
    void workspace.persist(next).catch((error) => setStatus(`草稿尚未持久化：${error.message}`));
  }

  async function changed(result, message) {
    void workspace.refreshCatalog();
    try {
      await edit({ address: result?.address });
      if (message) setStatus(message);
    } catch (error) {
      setEditor(null);
      setPicker(null);
      setStatus(`${message ?? "操作已完成"}；无法打开结果：${error.message}`);
    }
  }

  function requireSaved() {
    if (editor.hasDraft) throw new Error("请先保存或放弃当前草稿。");
  }

  function select(entry, anchor) {
    if (picker === "move") return run(async () => {
      requireSaved();
      if (!window.confirm("移动后，指向旧地址的引用可能显示为缺失。继续移动？")) return;
      await changed(await workspace.move(editor, entry.address), "已移动素材");
    });
    const { resource } = editor;
    const edge = { kind: picker, target: entry.address, ...(anchor && { anchor }) };
    let { data } = resource;
    if (picker === "references" && resource.kind === "annotation") {
      const token = `[${addressKey(entry.address)}]`;
      const body = data.body.includes(token) ? data.body : `${data.body}${data.body ? " " : ""}${token}`;
      if (body.length > 16000) { setStatus("正文已满，请缩短后再添加引用。"); return; }
      data = { ...data, body };
    }
    update({ ...resource, data, relations: [...resource.relations, edge] }, { ...editor.targets, [addressKey(entry.address)]: entry });
    setPicker(null);
  }

  async function copyFeedback(targetAddress) {
    const key = addressKey(targetAddress);
    let markdown = "";
    try {
      markdown = await workspace.format(targetAddress);
    } catch (error) {
      setStatus(`无法格式化 #${key}：${error.message}`);
      return;
    }
    try {
      await copyTextToClipboard(markdown);
      markCopied(key);
      const isCurrentDraft = editor?.address && addressKey(editor.address) === key && editor.hasDraft;
      setStatus(
        isCurrentDraft
          ? `已复制 #${key} 的已保存版本 Markdown（未包含未保存草稿）`
          : `已复制 #${key} 的 Markdown 反馈`,
      );
    } catch (error) {
      setMarkdownPreview({ key, markdown });
      setStatus(error.message);
    }
  }

  async function copyMarkdownText(markdown, targetAddress) {
    const key = addressKey(targetAddress);
    try {
      await copyTextToClipboard(markdown);
      markCopied(key);
      setStatus(`已复制 #${key} 的 Markdown 反馈`);
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function copyText(text, label = "内容") {
    try {
      await copyTextToClipboard(text);
      setStatus(`已复制${label}`);
      return true;
    } catch (error) {
      setStatus(error.message);
      return false;
    }
  }

  const actions = {
    run,
    select,
    update,
    copyFeedback,
    copyMarkdownText,
    copyText,
    formatMarkdown: (targetAddress) => workspace.format(targetAddress),
    clearMarkdownPreview: () => setMarkdownPreview(null),
    open: (selection) => run(() => edit(selection)),
    save: () => run(async () => {
      try {
        const saved = await workspace.save(editor);
        await changed(saved, `${editor.address || editor.owner ? "已保存" : "已发布"} · ${entryLabel(saved.snapshot)}`);
      } catch (error) {
        if (error.code !== "VERSION_CONFLICT" && error.code !== "RESOURCE_NOT_FOUND") throw error;
        setEditor(await workspace.reconcile(editor));
        setPicker(null);
        setStatus("保存未提交。草稿已保留，请查看最新版本。");
      }
    }),
    continueLatest: () => run(async () => setEditor(await workspace.continueFromLatest(editor))),
    discard: () => run(async () => {
      if (!editor.hasDraft) { setStatus("没有未保存的草稿"); return; }
      await workspace.discard(editor);
      await edit({ address: editor.address, owner: editor.owner, kind: editor.resource.kind });
    }),
    pickMove: () => run(() => { requireSaved(); setPicker("move"); }),
    promote: () => run(async () => {
      requireSaved();
      if (!window.confirm("发布会移出当前归属。指向旧地址的引用将显示为缺失。")) return;
      await changed(await editor.observation.promote(), "已发布为独立素材");
    }),
    remove: () => run(async () => {
      if (!window.confirm("删除此素材及其收纳的素材？已有引用将显示为缺失。")) return;
      await editor.observation.remove();
      await changed({ address: editor.snapshot.parent ?? undefined }, "已删除素材");
    }),
  };

  const syncControls = (sync || pendingWrite) ? (
    <>
      {sync && (
        <Action
          className={sync.error ? "catalog-button sync-action-warning" : "catalog-button"}
          disabled={busy}
          onClick={() => run(async () => {
            const state = await workspace.connection.syncStatus(true);
            void workspace.refreshCatalog();
            if (editor?.address && !editor.hasDraft) await edit({ address: editor.address });
            setStatus(state.error ?? (state.pending ? "已存到插件，等待服务器同步" : "已检查同步队列"));
          })}
        >
          立即同步
        </Action>
      )}
      {sync?.error && workspace.connection.resetLocalReplica && (
        <Action
          className="catalog-button sync-action-warning"
          disabled={busy}
          onClick={() => run(async () => {
            if (!window.confirm("清空插件本地所有待同步数据与旧库绑定，并重新绑定当前服务器素材库？此操作不可撤销。")) return;
            const state = await workspace.connection.resetLocalReplica();
            void workspace.refreshCatalog();
            setEditor(null);
            history.replaceState(null, "", location.pathname);
            setStatus(state.error ?? "已清空插件本地数据并重新绑定服务器素材库");
          })}
        >
          清空本地并重绑
        </Action>
      )}
      {pendingWrite && (
        <Action
          className="catalog-button sync-action-warning"
          disabled={busy}
          onClick={() => run(async () => {
            const receipt = await workspace.connection.recoverWrite();
            if (!receipt) { setStatus("没有待确认的操作"); return; }
            await changed(receipt.value ?? { address: editor?.snapshot?.parent }, "已确认上一次操作");
          })}
        >
          确认上一次操作
        </Action>
      )}
    </>
  ) : null;

  const toolbar = (
    <>
      <Action className="catalog-button create-note" disabled={busy} onClick={() => actions.open({})}>
        <Plus size={16}/>新建批注
      </Action>
      <Action aria-label="素材工具" title="素材工具" popoverTarget="library-tools"><Ellipsis size={18}/></Action>
      <div popover="auto" id="library-tools" ref={menu} onClick={() => menu.current.hidePopover()}>
      <Action disabled={busy} onClick={() => actions.open({ kind: "react-component" })}>
        <Component size={16}/>登记 React 组件
      </Action>
      <Action disabled={busy} onClick={() => fileInput.current.click()}>
        <FileUp size={16}/>导入文件或图片
      </Action>
      <input
        ref={fileInput}
        type="file"
        hidden
        onChange={(event) => {
          const file = event.target.files[0];
          event.target.value = "";
          if (file) void run(async () => changed(await workspace.import(file), "已导入素材"));
        }}
      />
      <Action disabled={busy} onClick={() => run(() => downloadLatest(workspace.library))}>
        <Download size={16}/>下载最近保存的反馈
      </Action>
      </div>
    </>
  );

  const syncSummary = sync?.error
    ? sync.error
    : sync?.pending
      ? `已存到插件 · ${sync.pending} 项待同步`
      : "";
  const combinedStatus = [status, syncSummary].filter(Boolean).join(" · ");
  const statusTone = sync?.error || pendingWrite
    ? "warning"
    : status.startsWith("已复制") || status.startsWith("已保存") || status.startsWith("已发布")
      ? "success"
      : "neutral";

  return (
    <WorkspaceLayout
      queue={queue}
      selectionKey={editor?.address && addressKey(editor.address)}
      onSelectRow={row => actions.open({ address: row.address })}
      reading={Boolean(editor)}
      selection={editor?.draftKey}
      onBack={() => { setEditor(null); history.pushState(null, "", location.pathname); }}
      modeLabel={isExtension ? "扩展素材库" : "本机服务"}
      syncControls={syncControls}
      toolbar={toolbar}
      status={combinedStatus}
      statusTone={statusTone}
      theme={theme}
      onToggleTheme={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
      catalog={
        <Catalog
          queue={queue}
          connection={workspace.connection}
          selected={editor?.address && addressKey(editor.address)}
          onSelect={({ address }) => actions.open({ address })}
          renderRowActions={(row) => {
            const key = addressKey(row.address);
            const isCopied = copiedKey === key;
            return (
              <IconButton
                label={`复制 #${key} 的 Markdown 反馈`}
                aria-label={`复制 #${key} 的 Markdown 反馈`}
                tooltip={isCopied ? "已复制" : "复制 Markdown 反馈"}
                icon={<IconCopyAnimated copied={isCopied} size={14} />}
                tone="secondary"
                size="sm"
                shape="circle"
                requireTrusted
                onClick={() => void copyFeedback(row.address)}
              />
            );
          }}
        />
      }
    >
      {editor && <ResourceEditor
        reviewControl={editor.snapshot?.stamp &&
          <ReviewControl queue={queue} snapshot={editor.snapshot}/>}
        editor={editor}
        busy={busy}
        connection={workspace.connection}
        actions={actions}
        picker={picker}
        setPicker={setPicker}
        onError={setStatus}
        copiedKey={copiedKey}
        markdownPreview={markdownPreview}
      />}
    </WorkspaceLayout>
  );
}

const isExtension = location.protocol === "chrome-extension:";
const cache = createCatalogCache();
const connection = isExtension ? new BrowserLibrary(chrome.runtime) : new WebLibrary();
const workspace = new LibraryWorkspace(connection, cache);
const hostElement = document.querySelector("#library");
const root = hostElement.attachShadow({ mode: "open" });
const style = document.createElement("style");
style.setAttribute("data-annotation-all-styles", designSystemStyleIds);
style.textContent = [designSystemCss, catalogStyles, stylesheet, deliveryStyles].join("\n");
const mount = document.createElement("div");
root.append(style, mount);
createRoot(mount).render(
  <QueryClientProvider client={cache}>
    <LibraryPage workspace={workspace} isExtension={isExtension} hostElement={hostElement} />
  </QueryClientProvider>,
);
