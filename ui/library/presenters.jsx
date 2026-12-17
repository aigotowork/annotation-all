import { useState } from "react";
import {
  EmptyState,
  IconButton,
  IconCopyAnimated,
} from "../design-system/index.ts";
import { Action, addressKey } from "../catalog.jsx";

function formatBytes(byteLength) {
  if (!Number.isFinite(byteLength) || byteLength < 0) return null;
  if (byteLength < 1024) return `${byteLength} B`;
  if (byteLength < 1024 * 1024) return `${(byteLength / 1024).toFixed(1)} KB`;
  return `${(byteLength / (1024 * 1024)).toFixed(2)} MB`;
}

function estimateBase64Bytes(base64) {
  if (typeof base64 !== "string" || !base64.length) return null;
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

function formatRect(rect) {
  if (!rect || !Number.isFinite(rect.x) || !Number.isFinite(rect.y)) return null;
  const pos = `${Math.round(rect.x)}, ${Math.round(rect.y)}`;
  if (Number.isFinite(rect.width) && Number.isFinite(rect.height)) {
    return `${pos} · ${Math.round(rect.width)}×${Math.round(rect.height)}px`;
  }
  return pos;
}

export function PageSource({ data }) {
  const pages = data.pages ?? [data];
  return (
    <div className="page-source">
      <div className="section-header-row source-label">
        <h3>网页信息（插件补充）</h3>
        {pages.length > 1 && <span className="meta-chip">{pages.length} 个页面</span>}
      </div>
      <div className="page-source-list">
        {pages.map(({ title, url, viewport, strokes, layout }, index) => (
          <div className="page-source-item" key={`${url}:${index}`}>
            <div className="page-source-main">
              {pages.length > 1 && <strong>{title || "网页"}</strong>}
              {/^https?:\/\//i.test(url) ? <a className="page-source-url" href={url} target="_blank" rel="noreferrer">{url}</a> : <span className="page-source-url">{url}</span>}
            </div>
            {(viewport || strokes?.length > 0 || layout?.items?.length > 0) && (
              <div className="meta-chip-row">
                {viewport && (
                  <span className="meta-chip">
                    视口 {viewport.width}×{viewport.height}
                  </span>
                )}
                {layout?.items?.length > 0 && (
                  <span className="meta-chip">
                    布局区块 {layout.items.length}（{layout.mode}）
                  </span>
                )}
                {strokes?.length > 0 && (
                  <span className="meta-chip">笔迹 {strokes.length}</span>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const priorityLabels = { high: "高", medium: "中", low: "低" };

export function PageFeedbackContents({ snapshot, onOpen, onCopyAddress, copiedKey, busy }) {
  const contents = snapshot.children ?? [];
  const annotations = contents.filter((entry) => entry.kind === "annotation");
  const evidence = contents.filter((entry) => entry.kind !== "annotation");
  const renderRow = (entry) => {
    const key = addressKey(entry.address);
    const isCopied = copiedKey === key;
    return (
      <li className={`feedback-item-row${entry.kind === "annotation" ? " feedback-item-annotation" : ""}`} key={key}>
        <div className="feedback-item-main">
          <Action
            className="catalog-button feedback-item-open"
            disabled={busy}
            onClick={() => onOpen({ address: entry.address })}
          >
            <span className="feedback-reference">{key} · </span>
            <span className="feedback-text">
              {entry.body && !entry.body.startsWith(entry.title) && <strong>{entry.title}</strong>}
              {entry.body || entry.title}
              {entry.replies?.map((reply) => (
                <span className="inline-reply" key={reply.requestId}>
                  {reply.round ? `第 ${reply.round} 轮 · ` : ""}Agent 回复：{reply.body}
                </span>
              ))}
            </span>
          </Action>
          {(entry.priority || entry.componentPath?.length > 0 || entry.selector) && (
            <div className="feedback-item-meta">
              {entry.priority && (
                <span className={`feedback-priority feedback-priority-${entry.priority}`}>
                  {priorityLabels[entry.priority] ?? entry.priority}
                </span>
              )}
              {entry.componentPath?.length > 0 && (
                <code className="feedback-component-chip" title={entry.componentPath.join(" › ")}>
                  {entry.componentPath.slice(-3).join(" › ")}
                </code>
              )}
              {!entry.componentPath?.length && entry.selector && (
                <code className="feedback-component-chip">{entry.selector}</code>
              )}
            </div>
          )}
        </div>
        {onCopyAddress && (
          <IconButton
            className="feedback-item-copy"
            label={`复制 ${key} 的 Markdown 反馈`}
            aria-label={`复制 ${key} 的 Markdown 反馈`}
            tooltip={isCopied ? "已复制" : "复制此条 Markdown"}
            icon={<IconCopyAnimated copied={isCopied} size={14} />}
            tone="secondary"
            size="sm"
            shape="circle"
            disabled={busy}
            requireTrusted
            onClick={() => onCopyAddress(entry.address)}
          />
        )}
      </li>
    );
  };
  return (
    <section className="page-feedback-contents" aria-label="页面批注与截图">
      <div className="section-header-row">
        <h3>{annotations.length ? "页面批注与回复" : "页面批注与截图"}</h3>
        {contents.length > 0 && (
          <span className="meta-chip">
            {annotations.length ? `${annotations.length} 条批注` : `${contents.length} 项`}
            {annotations.length && evidence.length ? ` · ${evidence.length} 项证据` : ""}
          </span>
        )}
      </div>
      {contents.length ? (
        <>
          {annotations.length > 0 && <ul className="feedback-item-list">{annotations.map(renderRow)}</ul>}
          {evidence.length > 0 && (annotations.length > 0 ? (
            <details className="feedback-evidence-group">
              <summary>原始截图与 DOM 证据（{evidence.length} 项）</summary>
              <ul className="feedback-item-list">{evidence.map(renderRow)}</ul>
            </details>
          ) : (
            <ul className="feedback-item-list">{evidence.map(renderRow)}</ul>
          ))}
        </>
      ) : (
        <EmptyState compact tone="neutral" title="暂无页面批注或截图" />
      )}
    </section>
  );
}

function CopyableCodeRow({ label, value, onCopyText }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;

  async function handleCopy() {
    if (!onCopyText) return;
    const ok = await onCopyText(value, label);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  }

  return (
    <div className="inspector-row">
      <span className="inspector-label">{label}</span>
      <div className="inspector-code-wrap">
        <code className="inspector-code">{value}</code>
        {onCopyText && (
          <IconButton
            label={`复制${label}`}
            tooltip={copied ? "已复制" : `复制${label}`}
            icon={<IconCopyAnimated copied={copied} size={13} />}
            tone="secondary"
            size="sm"
            shape="circle"
            requireTrusted
            onClick={() => void handleCopy()}
          />
        )}
      </div>
    </div>
  );
}

export function DomElementInspector({ data, onCopyText }) {
  const cssLocator = data.locators?.find(({ strategy }) => strategy === "css")?.value;
  const idLocator = data.locators?.find(({ strategy }) => strategy === "id")?.value;
  const observed = data.observed ?? {};
  const component = data.component;
  const rectText = formatRect(observed.rect);

  return (
    <div className="inspector-stack">
      <div className="inspector-card">
        <div className="section-header-row">
          <h3>元素摘要</h3>
          {observed.tag && <span className="meta-chip">&lt;{observed.tag}&gt;</span>}
        </div>
        <div className="inspector-grid">
          {observed.textExcerpt && (
            <div className="inspector-row">
              <span className="inspector-label">可见文本</span>
              <span className="inspector-value">{observed.textExcerpt}</span>
            </div>
          )}
          {observed.accessibleName && observed.accessibleName !== observed.textExcerpt && (
            <div className="inspector-row">
              <span className="inspector-label">无障碍名称</span>
              <span className="inspector-value">{observed.accessibleName}</span>
            </div>
          )}
          <CopyableCodeRow label="CSS 选择器" value={cssLocator} onCopyText={onCopyText} />
          {idLocator && <CopyableCodeRow label="元素 ID" value={idLocator} onCopyText={onCopyText} />}
          {rectText && (
            <div className="inspector-row">
              <span className="inspector-label">位置与尺寸</span>
              <span className="inspector-value">{rectText}</span>
            </div>
          )}
          {data.url && (
            <div className="inspector-row">
              <span className="inspector-label">来源页面</span>
              <span className="inspector-value inspector-url">{data.url}</span>
            </div>
          )}
        </div>
      </div>

      {component && (
        <div className="inspector-card">
          <div className="section-header-row">
            <h3>React 组件信息</h3>
            <span className="meta-chip">{component.name}</span>
          </div>
          <div className="inspector-grid">
            {component.componentPath?.length > 0 && (
              <div className="inspector-row">
                <span className="inspector-label">组件路径</span>
                <code className="inspector-code">{component.componentPath.join(" → ")}</code>
              </div>
            )}
            {component.source && (
              <CopyableCodeRow label="源码位置" value={component.source} onCopyText={onCopyText} />
            )}
          </div>
        </div>
      )}

      {data.details && (
        <details className="inspector-disclosure">
          <summary>元素现场快照（样式、属性与 DOM 状态）</summary>
          <pre>{JSON.stringify(data.details, null, 2)}</pre>
        </details>
      )}

      {data.diagnostic && (
        <details className="inspector-disclosure">
          <summary>React 诊断快照（{data.diagnostic.nodes?.length ?? 0} 个节点）</summary>
          <pre>{JSON.stringify(data.diagnostic, null, 2)}</pre>
        </details>
      )}
    </div>
  );
}

export function ImagePresenter({ data }) {
  const bytes = formatBytes(data.byteLength ?? estimateBase64Bytes(data.content));
  return (
    <div className="editor-binary">
      <div className="image-stage">
        <img
          className="preview"
          alt={data.name || "图片素材"}
          src={`data:${data.mimeType};base64,${data.content}`}
        />
      </div>
      <div className="meta-chip-row">
        {data.name && <span className="meta-chip">{data.name}</span>}
        {data.mimeType && <span className="meta-chip">{data.mimeType}</span>}
        {bytes && <span className="meta-chip">{bytes}</span>}
        {data.captured && <span className="meta-chip">会话截图</span>}
        {data.pageMarkers?.length > 0 && (
          <span className="meta-chip">包含 {data.pageMarkers.length} 个画面标记</span>
        )}
        {data.original && <span className="meta-chip">含原图</span>}
      </div>
      <details className="inspector-disclosure">
        <summary>查看技术元数据</summary>
        <pre>{JSON.stringify(data, (key, value) => (key === "content" ? undefined : value), 2)}</pre>
      </details>
    </div>
  );
}

export function FilePresenter({ data }) {
  const bytes = formatBytes(data.byteLength ?? estimateBase64Bytes(data.content));
  return (
    <div className="inspector-stack">
      <div className="inspector-card">
        <div className="section-header-row">
          <h3>文件信息</h3>
          {bytes && <span className="meta-chip">{bytes}</span>}
        </div>
        <div className="inspector-grid">
          <div className="inspector-row">
            <span className="inspector-label">文件名</span>
            <span className="inspector-value">{data.name || "未命名文件"}</span>
          </div>
          {data.mimeType && (
            <div className="inspector-row">
              <span className="inspector-label">MIME 类型</span>
              <code className="inspector-code">{data.mimeType}</code>
            </div>
          )}
        </div>
      </div>
      <details className="inspector-disclosure">
        <summary>查看技术元数据</summary>
        <pre>{JSON.stringify(data, (key, value) => (key === "content" ? undefined : value), 2)}</pre>
      </details>
    </div>
  );
}

export function MarkdownPreviewPanel({
  markdown,
  loading,
  error,
  hasDraft,
  copied,
  onCopy,
  onClose,
}) {
  const lines = markdown ? markdown.split("\n").length : 0;
  return (
    <section className="markdown-preview-panel" aria-label="Markdown 反馈预览">
      <div className="markdown-preview-header">
        <div className="markdown-preview-title">
          <h3>Agent 反馈 Markdown 预览</h3>
          {markdown && (
            <span className="meta-chip">
              {lines} 行 · {markdown.length} 字符
            </span>
          )}
        </div>
        <div className="markdown-preview-actions">
          {markdown && onCopy && (
            <Action
              className="catalog-button markdown-copy-btn"
              onClick={onCopy}
            >
              <IconCopyAnimated copied={copied} size={14} />
              <span>{copied ? "已复制" : "复制内容"}</span>
            </Action>
          )}
          {onClose && <Action onClick={onClose}>收起预览</Action>}
        </div>
      </div>
      {hasDraft && (
        <p className="markdown-preview-note">
          当前预览基于最近一次已保存版本，尚未保存的本地草稿不会包含在内。
        </p>
      )}
      {markdown?.includes("http://127.0.0.1:") && <p className="markdown-preview-note">本机链接仅在本机可用。跨设备交付请使用「发送给 Agent」并核对附件。</p>}
      {loading ? (
        <p className="markdown-preview-loading" role="status">
          正在生成 Markdown 反馈…
        </p>
      ) : error ? (
        <p className="relation-missing" role="alert">
          无法生成预览：{error}
        </p>
      ) : (
        <pre className="markdown-preview-code">{markdown}</pre>
      )}
    </section>
  );
}
