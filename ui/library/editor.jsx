import { useEffect, useMemo, useState } from "react";
import { ResourceAddress } from "../../extension/domain/resource-address.js";
import { resourceTypes } from "../../extension/domain/resource-types.js";
import {
  AdaptiveActionBar,
  EmptyState,
  IconChevronLeft,
  InlineBanner,
  useEnsureStyles,
} from "../design-system/index.ts";
import { css as tokensCss } from "../design-system/tokens.scss";
import { Action, addressKey, entryLabel } from "../catalog.jsx";
import { downloadBinary, downloadDraft, downloadGraph } from "./download.js";
import { ResourceEditorActionModel } from "./editor-action-model.js";
import { MaterialPicker } from "./material-picker.jsx";
import { DeliveryPanel } from "./delivery.jsx";
import { EvidenceEditor } from "./evidence-editor.jsx";
import {
  DomElementInspector,
  FilePresenter,
  ImagePresenter,
  MarkdownPreviewPanel,
  PageFeedbackContents,
  PageSource,
} from "./presenters.jsx";

const fields = {
  annotation: [
    ["title", "批注标题", 120],
    ["body", "批注正文", 16000, true],
  ],
  "react-component": [
    ["name", "组件名称", 120],
    ["source", "组件来源", 2048],
  ],
};
const relationLabels = { owns: "收纳", references: "引用", annotates: "批注目标" };
const pickerTitles = {
  references: "选择要引用的素材",
  annotates: "选择批注目标",
  move: "选择移动目标归属",
};

function formatReplyTime(createdAt) {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return String(createdAt ?? "");
  return date.toLocaleString(undefined, {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ResourceContent({ editor, onUpdate, onOpen, run, busy = false, readOnlyNote = null, onCopyText }) {
  const { resource, stale } = editor;
  const readOnly = Boolean(stale || busy);
  if (resource.kind === "page-feedback") return <PageSource data={resource.data} />;
  if (fields[resource.kind]) {
    const content = (
      <div className={readOnlyNote ? "library-fields library-fields-readonly" : "library-fields"}>
        {readOnlyNote && <div className="editor-version-label">{readOnlyNote}</div>}
        {fields[resource.kind].map(([key, label, maxLength, multiline]) => {
          const Field = multiline ? "textarea" : "input";
          return (
            <label key={key}>
              <span className="field-label">{label}</span>
              <Field
                value={resource.data[key] ?? ""}
                maxLength={maxLength}
                readOnly={readOnly}
                aria-readonly={readOnly || undefined}
                onChange={(event) => {
                  if (readOnly) return;
                  onUpdate?.({ ...resource, data: { ...resource.data, [key]: event.target.value } });
                }}
              />
            </label>
          );
        })}
        {resource.data.page && <PageSource data={resource.data.page} />}
      </div>
    );
    return resource.kind === "annotation" ? (
      <EvidenceEditor key={editor.draftKey} editor={editor} readOnly={readOnly} onUpdate={onUpdate} run={run} onOpen={onOpen}>
        {content}
      </EvidenceEditor>
    ) : content;
  }
  if (resource.kind === "dom-element") {
    return <DomElementInspector data={resource.data} onCopyText={onCopyText} />;
  }
  if (resource.kind === "image") {
    return <ImagePresenter data={resource.data} />;
  }
  if (resource.kind === "file") {
    return <FilePresenter data={resource.data} />;
  }
  const { data } = resource;
  return (
    <div className="editor-binary">
      <pre>{JSON.stringify(data, (key, value) => (key === "content" ? undefined : value), 2)}</pre>
    </div>
  );
}

function BreadcrumbNav({ address, owner, parent, busy, onOpen }) {
  const backTarget = parent ?? (!address ? owner : null);
  if (!backTarget) return null;

  const current = address ? ResourceAddress.from(address) : null;
  const ancestors = [];
  if (current) {
    let cursor = current.parent;
    while (cursor) {
      ancestors.unshift(cursor.snapshot());
      cursor = cursor.parent;
    }
  } else if (owner) {
    let cursor = ResourceAddress.from(owner);
    while (cursor) {
      ancestors.unshift(cursor.snapshot());
      cursor = cursor.parent;
    }
  }

  return (
    <nav className="editor-breadcrumbs" aria-label="素材层级导航">
      <Action
        className="catalog-button breadcrumb-back"
        disabled={busy}
        onClick={() => onOpen({ address: backTarget })}
      >
        <IconChevronLeft size={13} />
        <span>返回 #{addressKey(backTarget)}</span>
      </Action>
      <ol className="breadcrumb-trail">
        {ancestors.map((ancestor) => {
          const key = addressKey(ancestor);
          return (
            <li key={key} className="breadcrumb-step">
              <Action
                className="breadcrumb-link"
                disabled={busy}
                onClick={() => onOpen({ address: ancestor })}
              >
                #{key}
              </Action>
              <span className="breadcrumb-sep" aria-hidden="true">/</span>
            </li>
          );
        })}
        <li className="breadcrumb-current" aria-current="page">
          {current ? `#${current.key}` : "新建批注"}
        </li>
      </ol>
    </nav>
  );
}

function Relations({ editor, onOpen, onUpdate }) {
  const { address, owner, resource, targets, stale, snapshot } = editor;
  const pageFeedback = resource.kind === "page-feedback";
  const visibleRelations = resource.relations
    .map((edge, index) => {
      const { kind, localId, anchor } = edge;
      const targetAddress =
        kind === "owns" ? ResourceAddress.from(address).child(localId).snapshot() : edge.target;
      const key = addressKey(targetAddress);
      const target = targets[key];
      if (kind === "owns" && (pageFeedback || editor.savedEvidence?.some(item => item.localId === localId))) return null;
      const pageLocation = ["dom-element", "viewport-point"].includes(target?.kind);
      if (
        pageLocation &&
        kind === "annotates" &&
        resource.relations.some(
          (relation) =>
            relation.kind === "owns" &&
            addressKey(ResourceAddress.from(address).child(relation.localId)) === key,
        )
      ) {
        return null;
      }
      const required = owner && kind === "annotates" && key === addressKey(owner);
      return { edge, index, kind, anchor, targetAddress, key, target, pageLocation, required };
    })
    .filter(Boolean);

  if (!visibleRelations.length && !(snapshot?.annotations?.length > 0)) {
    return null;
  }

  return (
    <section className="relations" aria-label="素材关系">
      {visibleRelations.length > 0 && (
        <div className="relations-group">
          <h3>关联与定位</h3>
          <div className="relation-list">
            {visibleRelations.map(({ edge, index, kind, anchor, targetAddress, key, target, pageLocation, required }) => {
              function remove() {
                const data =
                  kind === "references" && resource.kind === "annotation"
                    ? { ...resource.data, body: resource.data.body.replaceAll(`[${key}]`, "") }
                    : resource.data;
                onUpdate({ ...resource, data, relations: resource.relations.filter((relation) => relation !== edge) });
              }
              return (
                <div className="relation" key={`${kind}:${key}:${index}`}>
                  <span className="relation-meta">
                    {pageLocation ? "网页定位" : relationLabels[kind]}
                    {anchor && ` · ${Object.values(anchor).slice(1).join(", ")}`}
                  </span>
                  {target ? (
                    <Action onClick={() => onOpen({ address: targetAddress })}>{entryLabel(target)}</Action>
                  ) : (
                    <span className="relation-missing">素材缺失 · {key}</span>
                  )}
                  {kind !== "owns" && !pageFeedback && !stale && !required && (
                    <Action onClick={remove}>移除关系</Action>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {snapshot?.annotations?.length > 0 && (
        <div className="relation-annotations">
          <h3>关于此素材的批注</h3>
          <div className="actions">
            {snapshot.annotations.map((entry) => (
              <Action key={addressKey(entry.address)} onClick={() => onOpen({ address: entry.address })}>
                {entryLabel(entry)}
              </Action>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function ResourceEditor({
  reviewControl = /** @type {import('react').ReactNode} */ (null),
  editor,
  busy,
  connection,
  actions,
  picker,
  setPicker,
  onError,
  copiedKey = /** @type {string | null} */ (null),
  markdownPreview = /** @type {{ key: string; markdown: string } | null} */ (null),
}) {
  const tokenRef = useEnsureStyles("ba-tokens", tokensCss);
  const [localPreviewOpen, setLocalPreviewOpen] = useState(false);
  const [previewState, setPreviewState] = useState({ key: null, markdown: "", loading: false, error: "" });

  const currentKey = editor?.address ? addressKey(editor.address) : null;
  const currentStamp = editor?.snapshot?.stamp ?? null;
  const externalPreview =
    markdownPreview && markdownPreview.key === currentKey ? markdownPreview : null;
  const previewOpen = Boolean(localPreviewOpen || externalPreview);

  useEffect(() => {
    setLocalPreviewOpen(false);
    setPreviewState({ key: null, markdown: "", loading: false, error: "" });
  }, [currentKey, currentStamp]);

  async function togglePreview() {
    if (previewOpen) {
      setLocalPreviewOpen(false);
      actions.clearMarkdownPreview?.();
      return;
    }
    if (!editor?.address || !actions.formatMarkdown) return;
    setLocalPreviewOpen(true);
    if (previewState.key === currentKey && previewState.markdown) return;
    setPreviewState({ key: currentKey, markdown: "", loading: true, error: "" });
    try {
      const markdown = await actions.formatMarkdown(editor.address);
      setPreviewState({ key: currentKey, markdown, loading: false, error: "" });
    } catch (error) {
      setPreviewState({ key: currentKey, markdown: "", loading: false, error: error.message });
    }
  }

  const actionModel = useMemo(() => {
    if (!editor || editor.missing) return null;
    return new ResourceEditorActionModel(editor, {
      busy,
      actions,
      setPicker,
      downloads: { downloadBinary, downloadDraft, downloadGraph },
      copied: Boolean(currentKey && copiedKey === currentKey),
      previewOpen,
      onTogglePreview: actions.formatMarkdown ? () => void togglePreview() : undefined,
    });
  }, [editor, busy, actions, setPicker, copiedKey, currentKey, previewOpen]);

  if (!editor) {
    return (
      <section ref={tokenRef} className="editor editor-empty" aria-busy={busy} data-busy={busy ? "true" : undefined}>
        <EmptyState
          tone="neutral"
          title="选择素材以查看、复制或编辑"
          detail="从左侧目录点选页面反馈或批注，可一键复制为 Agent 可读的 Markdown，或查看元素与截图详情。"
          action={
            actions?.open
              ? {
                  id: "empty-create-annotation",
                  label: "新建独立批注",
                  priority: "primary",
                  tone: "primary",
                  disabled: busy,
                  requireTrusted: true,
                  onSelect: () => actions.open({}),
                }
              : undefined
          }
        />
      </section>
    );
  }

  if (editor.missing) {
    const missing = ResourceAddress.from(editor.missing);
    const primaryAction = missing.parent
      ? {
          id: "open-parent",
          label: "打开上级",
          priority: "primary",
          tone: "primary",
          disabled: busy,
          requireTrusted: true,
          onSelect: () => actions.open({ address: missing.parent.snapshot() }),
        }
      : editor.hasDraft
        ? {
            id: "download-draft",
            label: "下载草稿",
            priority: "primary",
            tone: "secondary",
            disabled: busy,
            requireTrusted: true,
            onSelect: () => downloadDraft(editor.resource),
          }
        : undefined;

    return (
      <section
        ref={tokenRef}
        className="editor editor-missing"
        aria-busy={busy}
        data-busy={busy ? "true" : undefined}
        inert={busy || undefined}
      >
        <EmptyState
          tone="warning"
          title="素材缺失"
          detail={`未找到编号 ${missing.key} 对应的素材，可能已被移动或删除。`}
          action={primaryAction}
        />
        {missing.parent && editor.hasDraft && (
          <div className="editor-missing-secondary">
            <Action disabled={busy} onClick={() => downloadDraft(editor.resource)}>
              下载草稿
            </Action>
          </div>
        )}
      </section>
    );
  }

  const { address, owner, resource, stale, snapshot } = editor;
  const pageFeedback = resource.kind === "page-feedback";
  const previous = editor.stale ? resource : editor.previousDraft;
  const heading = actionModel.getHeading();
  const statusBadge = actionModel.getStatusBadge();
  const actionDescriptors = actionModel.buildActions();

  const effectivePreviewMarkdown = externalPreview?.markdown ?? previewState.markdown;
  const effectivePreviewLoading = !externalPreview && previewState.loading;
  const effectivePreviewError = !externalPreview ? previewState.error : "";

  const leadingSlot = (
    <div className="editor-identity">
      <h2 className="editor-heading" title={heading.fullLabel}>
        {heading.addressLabel && <span className="editor-address">#{heading.addressLabel}</span>}
        <span className="editor-title">{heading.title}</span>
        {heading.addressLabel && heading.title !== heading.typeLabel && (
          <span className="editor-kind-badge">{heading.typeLabel}</span>
        )}
      </h2>
      {statusBadge && (
        <span className={`editor-status-pill editor-status-${statusBadge.tone}`} role="status">
          {statusBadge.spinning && <span className="editor-spinner" aria-hidden="true" />}
          <span>{statusBadge.label}</span>
        </span>
      )}
    </div>
  );

  return (
    <section
      ref={tokenRef}
      className="editor"
      aria-busy={busy}
      data-busy={busy ? "true" : undefined}
      inert={busy || undefined}
    >
      {busy && <div className="editor-busy-bar" aria-hidden="true" />}
      <BreadcrumbNav
        address={address}
        owner={owner}
        parent={snapshot?.parent}
        busy={busy}
        onOpen={actions.open}
      />
      <div className="reader-toolbar">
        {leadingSlot}
        <div className="reader-toolbar-actions">
          <AdaptiveActionBar
            className="editor-header-bar"
            density="compact"
            maxInline={3}
            ariaLabel="素材操作"
            overflowLabel="更多操作"
            actions={actionDescriptors}
          />
          {reviewControl}
        </div>
      </div>
      <DeliveryPanel editor={editor} onOpenRouting={actions.openRouting} />
      {previewOpen && address && (
        <MarkdownPreviewPanel
          markdown={effectivePreviewMarkdown}
          loading={effectivePreviewLoading}
          error={effectivePreviewError}
          hasDraft={editor.hasDraft}
          copied={Boolean(currentKey && copiedKey === currentKey)}
          onCopy={
            actions.copyMarkdownText
              ? () => actions.copyMarkdownText(effectivePreviewMarkdown, address)
              : actions.copyFeedback
                ? () => actions.copyFeedback(address)
                : undefined
          }
          onClose={() => {
            setLocalPreviewOpen(false);
            actions.clearMarkdownPreview?.();
          }}
        />
      )}
      {picker && !pageFeedback && !stale && (
        <div className="picker-drawer">
          <div className="picker-drawer-header">
            <h3>{pickerTitles[picker] ?? "选择素材"}</h3>
          </div>
          <MaterialPicker
            key={picker}
            mode={picker}
            connection={connection}
            address={address}
            onSelect={actions.select}
            onError={onError}
            onClose={() => setPicker(null)}
          />
        </div>
      )}
      {stale && (
        <InlineBanner
          className="editor-conflict-banner"
          tone="warning"
          title="当前内容基于最新版本（只读），本地草稿已保留"
          detail="点击「继续编辑」以在最新版上继续修改，本地旧草稿可在下方展开对照。"
        />
      )}
      {(!stale || snapshot) && (
        <>
          {pageFeedback && snapshot && (
            <PageFeedbackContents
              snapshot={snapshot}
              onOpen={actions.open}
              onCopyAddress={actions.copyFeedback}
              copiedKey={copiedKey}
              busy={busy}
            />
          )}
          <ResourceContent
            run={actions.run}
            onOpen={actions.open}
            editor={stale ? { ...editor, resource: snapshot.resource } : editor}
            onUpdate={actions.update}
            busy={busy}
            readOnlyNote={stale ? "最新版本（只读）" : null}
            onCopyText={actions.copyText}
          />
          {snapshot?.replies?.length > 0 && (
            <section className="editor-replies" aria-label="代理回复">
              <div className="section-header-row">
                <h3>代理回复</h3>
                <span className="meta-chip">{snapshot.replies.length} 条</span>
              </div>
              <ul className="reply-list">
                {snapshot.replies.map(({ id, requestId, body, createdAt }) => {
                  const fullTime = new Date(createdAt).toLocaleString();
                  return (
                    <li className="reply-item" key={`${id}:${requestId}`}>
                      <p className="reply-body">{body}</p>
                      <footer className="reply-meta">
                        <time dateTime={createdAt} title={fullTime}>
                          {formatReplyTime(createdAt)}
                        </time>
                      </footer>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <Relations
            editor={stale ? { ...editor, resource: snapshot.resource } : editor}
            onOpen={actions.open}
            onUpdate={actions.update}
          />
        </>
      )}
      {previous && (
        <details className="draft-comparison">
          <summary>{stale ? "本地旧草稿对比" : "本地旧草稿"}</summary>
          <div className="draft-comparison-body">
            <ResourceContent editor={{ resource: previous, stale: true }} />
            {!stale && (
              <div className="draft-comparison-actions">
                <Action onClick={() => downloadDraft(previous)}>下载原草稿</Action>
              </div>
            )}
          </div>
        </details>
      )}
    </section>
  );
}
