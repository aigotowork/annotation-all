import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCheck, Inbox, MessageSquareText, Moon, Sun } from "lucide-react";
import { Action, addressKey } from "../../catalog.jsx";
import { IconButton } from "../../design-system/index.ts";
import { ReviewQueue } from "../review-queue.js";

export function WorkspaceLayout({ modeLabel, syncControls, toolbar, status, statusTone = "neutral",
  theme = "dark", onToggleTheme, catalog, children, reading = true, onBack = /** @type {(() => void) | undefined} */ (undefined), selection = "",
  queue, selectionKey = "", onSelectRow }) {
  const reader = useRef(null);
  useEffect(() => { if (reader.current) reader.current.scrollTop = 0; }, [selection, selectionKey]);
  const context = reading && selectionKey && queue?.catalog && queue.model.context(
    queue.catalog.entries, queue.catalog.internal ? "all" : queue.filter, selectionKey,
  );
  return <div className="workspace-shell" data-reading={reading} data-theme={theme}>
    <header className="workspace-header">
      <div className="workspace-brand">
        <MessageSquareText size={22} aria-hidden="true" />
        <h1>Annotation All</h1>
        <span>{modeLabel}</span>
      </div>
      <div className="workspace-controls">
        {syncControls}{toolbar}
        <IconButton label={theme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
          tooltip={theme === "dark" ? "浅色模式" : "深色模式"} tooltipSide="bottom"
          icon={theme === "dark" ? <Sun size={16}/> : <Moon size={16}/>} shape="rounded" requireTrusted onClick={onToggleTheme}/>
      </div>
    </header>
    <main className="library-grid">
      {catalog}
      <p className={`workspace-status workspace-status-${statusTone}`} role="status">{status}</p>
      <div className="reading-pane">
        {reading && onBack && <Action className="catalog-button mobile-back" onClick={onBack}><ArrowLeft size={16}/>收件箱</Action>}
        {context && <div className="queue-context">
          <span role="status">{context.empty ? "列表为空" : "当前素材不在列表中"}，阅读区操作仍针对 <strong>#{selectionKey}</strong></span>
          {context.next && onSelectRow && <Action onClick={() => onSelectRow(context.next)}>
            下一条 #{addressKey(context.next.address)}
          </Action>}
        </div>}
        <div className="reader" ref={reader}>
          {children || <div className="reader-empty"><Inbox size={38}/><h2>尚未选择反馈</h2></div>}
        </div>
      </div>
    </main>
  </div>;
}

const key = "annotation-all:reviewed";
export function useReviewQueue(persist = false) {
  const [model, setModel] = useState(() => {
    try { return new ReviewQueue(persist ? JSON.parse(localStorage.getItem(key)) : []); }
    catch { return new ReviewQueue(); }
  });
  const [catalog, setCatalog] = useState(null);
  const [filter, setFilter] = useState("all");
  function toggle(row) {
    const next = model.toggle(row);
    if (persist) localStorage.setItem(key, JSON.stringify(next));
    setModel(next);
  }
  return { model, filter, setFilter, catalog, setCatalog, toggle };
}

export function ReviewControl({ queue, snapshot }) {
  if (!ReviewQueue.accepts(snapshot)) return null;
  const done = queue.model.done(snapshot);
  return <Action className="catalog-button review-toggle" disabled={!snapshot.stamp} aria-pressed={done}
    title="仅在当前浏览器标记此版本" onClick={() => queue.toggle(snapshot)}>
    <CheckCheck size={16}/>{done ? "撤销处理" : "标为已处理"}
  </Action>;
}
