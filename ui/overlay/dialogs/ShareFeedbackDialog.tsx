import { useMemo } from "react";
import {
  DialogShell,
  InlineBanner,
  type ActionDescriptor,
} from "../../design-system";
import styles from "./styles.module.scss";

interface DraftResourceSummary {
  id: string;
  kind: string;
  name?: string;
  observed?: { textExcerpt?: string };
  component?: { name: string; source?: string };
  note?: { body: string };
  comments?: { id: string; body: string }[];
  target?: { rootId: string; localPath: string[] };
}

interface DraftCommentSummary {
  id: string;
  comment: string;
  resources?: DraftResourceSummary[];
}

export interface ShareFeedbackDialogProps {
  workspace?: {
    rootId: string;
    currentUrl: string;
    addresses: Record<string, { rootId: string; localPath: string[] }>;
    pages: {
      url: string;
      title: string;
      annotations: DraftCommentSummary[];
      screenshots: DraftResourceSummary[];
      composer?: DraftCommentSummary | null;
      strokes: number;
      blocks: number;
      pending?: boolean;
    }[];
  };
  sending?: boolean;
  policy?: { react: boolean; images: boolean };
  onSave?(): void;
  open: boolean;
  darkMode: boolean;
  onClose(): void;
  onConfirm(options: { react: boolean; images: boolean }): void;
}

function formatCompactUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.host.replace(/^www\./, "");
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    const query = parsed.search ? `${parsed.search.slice(0, 24)}${parsed.search.length > 24 ? "…" : ""}` : "";
    return `${host}${path}${query}` || rawUrl;
  } catch {
    return rawUrl.replace(/^https?:\/\/(www\.)?/, "");
  }
}

function IconExternalLink() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6.5 3.5H4a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 4 13.5h7a1.5 1.5 0 0 0 1.5-1.5V9.5" />
      <path d="M9.5 2.5h4v4" />
      <path d="M7.5 8.5l6-6" />
    </svg>
  );
}

export function ShareFeedbackDialog(props: ShareFeedbackDialogProps) {
  return props.open ? <ShareContents {...props} /> : null;
}

function ShareContents({
  darkMode,
  onClose,
  onConfirm,
  workspace,
  sending = true,
  policy,
  onSave,
}: ShareFeedbackDialogProps) {
  const react = policy?.react ?? true;
  const images = policy?.images ?? true;

  const labelFor = (id: string) => {
    const address = workspace?.addresses[id];
    return address ? [address.rootId, ...address.localPath].join(".") : "待保存";
  };

  const scopeSummary = useMemo(() => {
    const consequence = sending ? "发送后开始新草稿" : "保存后开始新草稿";
    if (!workspace) return consequence;
    const pageCount = workspace.pages.length;
    const itemCount = workspace.pages.reduce((total, page) => {
      const commentIds = new Set(page.annotations.map((item) => item.id));
      if (page.composer) commentIds.add(page.composer.id);
      return total + commentIds.size + page.screenshots.length;
    }, 0);
    return `${pageCount} 页 · ${itemCount} 条内容 · ${consequence}`;
  }, [workspace, sending]);

  const title = `${sending ? "发送证据" : "全部页面批注"}${workspace ? ` · #${workspace.rootId}` : ""}`;

  const actions: ActionDescriptor[] = [
    sending
      ? {
          id: "confirm-send",
          label: "发送",
          ariaLabel: "确认发送",
          priority: "primary",
          tone: "primary",
          onSelect: () => onConfirm({ react, images }),
        }
      : {
          id: "save-all",
          label: "保存",
          ariaLabel: "保存全部页面",
          priority: "primary",
          tone: "primary",
          onSelect: () => onSave?.(),
        },
  ];

  const footerLeading = (
    <button
      type="button"
      className={styles.secondaryButton}
      aria-label={sending ? "取消发送" : "继续编辑"}
      onClick={onClose}
    >
      {sending ? "取消" : "继续编辑"}
    </button>
  );

  return (
    <DialogShell
      open
      title={title}
      subtitle={scopeSummary}
      theme={darkMode ? "dark" : "light"}
      width="md"
      closeLabel="关闭"
      onClose={onClose}
      footerLeading={footerLeading}
      actions={actions}
    >
      <div className={styles.shareBody}>
        {workspace?.pages.map((page) => {
          const comments = new Map(page.annotations.map((note) => [note.id, note]));
          if (page.composer) comments.set(page.composer.id, page.composer);
          const isCurrent = page.url === workspace.currentUrl;
          const compactUrl = formatCompactUrl(page.url);

          return (
            <section className={styles.page} key={page.url}>
              <div className={styles.pageHeader}>
                <div className={styles.pageTitleRow}>
                  <h3 className={styles.pageTitle}>{page.title}</h3>
                  {isCurrent && <span className={styles.currentBadge}>当前页</span>}
                </div>
                <a
                  href={page.url}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.pageUrl}
                  title={page.url}
                >
                  <span className={styles.pageUrlText}>{compactUrl}</span>
                  <IconExternalLink />
                </a>
              </div>

              {page.pending && (
                <InlineBanner
                  tone="warning"
                  title="此页有尚未填写内容的选取"
                  detail="保存时不包含该空评论。"
                />
              )}

              <ul className={styles.itemList}>
                {[...comments.values()].map((note) => (
                  <li key={note.id} className={styles.itemRow}>
                    <div className={styles.itemLine}>
                      <strong className={styles.addressTag}>{labelFor(note.id)}</strong>
                      <span className={styles.itemText}>{note.comment || "样式调整"}</span>
                    </div>
                    {"resources" in note && note.resources?.length ? (
                      <ul className={styles.subList}>
                        {note.resources.map((resource) => (
                          <li key={resource.id} className={styles.subItem}>
                            <div className={styles.itemLine}>
                              <strong className={styles.addressTag}>
                                {labelFor(`${note.id}:${resource.id}`)}
                              </strong>
                              <span className={styles.itemText}>
                                {resource.name || resource.observed?.textExcerpt || resource.kind}
                              </span>
                            </div>
                            {resource.component && (
                              <div className={styles.metaNote}>
                                React: {resource.component.name} ·{" "}
                                {resource.component.source || "无源码元数据"}
                              </div>
                            )}
                            {resource.note?.body && (
                              <div className={styles.metaNote}>{resource.note.body}</div>
                            )}
                            {resource.comments?.map((comment) => (
                              <div key={comment.id} className={styles.itemLine}>
                                <strong className={styles.addressTag}>{labelFor(comment.id)}</strong>
                                <span className={styles.itemText}>{comment.body}</span>
                              </div>
                            ))}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}

                {page.screenshots.map((image) => (
                  <li key={image.id} className={styles.itemRow}>
                    <div className={styles.itemLine}>
                      <strong className={styles.addressTag}>{labelFor(image.id)}</strong>
                      <span className={styles.itemText}>{image.name}</span>
                    </div>
                    {image.comments?.map((comment) => (
                      <div key={comment.id} className={styles.itemLine}>
                        <strong className={styles.addressTag}>{labelFor(comment.id)}</strong>
                        <span className={styles.itemText}>{comment.body}</span>
                      </div>
                    ))}
                  </li>
                ))}
              </ul>

              {(page.strokes > 0 || page.blocks > 0) && (
                <p className={styles.pageStats}>
                  {page.strokes} 笔迹 · {page.blocks} 布局区块
                </p>
              )}
            </section>
          );
        })}

        {sending && (
          <div className={styles.consentGroup} role="note" aria-label="发送策略">
            <p className={styles.policySummary}>
              发送策略：{images ? "包含图片和文件" : "不含图片和文件"} · {react ? "包含 React 诊断" : "不含 React 诊断"}（可在设置中修改）
            </p>
          </div>
        )}
      </div>
    </DialogShell>
  );
}
