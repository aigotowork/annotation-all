import { useEffect, useMemo, useState } from "react";
import {
  DialogShell,
  IconCopyAnimated,
  type ActionDescriptor,
} from "../../design-system";
import styles from "./styles.module.scss";

export interface DiagnosticDialogProps {
  open: boolean;
  title: string;
  content: string;
  darkMode: boolean;
  onClose(): void;
}

interface ParsedDiagnosticSummary {
  schema?: string;
  component?: string;
  source?: string;
  url?: string;
  compactUrl?: string;
  capturedAt?: string;
  path?: string[];
  annotationCount?: number;
  firstComment?: string;
  propsPreview?: string;
}

function formatCompactUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.host.replace(/^www\./, "");
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return `${host}${path}` || rawUrl;
  } catch {
    return rawUrl.replace(/^https?:\/\/(www\.)?/, "");
  }
}

function parseDiagnosticSummary(content: string): ParsedDiagnosticSummary | null {
  try {
    const raw = JSON.parse(content) as Record<string, unknown>;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

    const target =
      raw.target && typeof raw.target === "object"
        ? (raw.target as Record<string, unknown>)
        : undefined;
    const annotations = Array.isArray(raw.annotations) ? raw.annotations : undefined;
    const first =
      annotations?.[0] && typeof annotations[0] === "object"
        ? (annotations[0] as Record<string, unknown>)
        : undefined;
    const props =
      target?.props && typeof target.props === "object"
        ? (target.props as Record<string, unknown>)
        : undefined;
    const url = typeof raw.url === "string" ? raw.url : undefined;

    return {
      schema: typeof raw.schema === "string" ? raw.schema : undefined,
      component:
        typeof target?.component === "string"
          ? target.component
          : typeof raw.component === "string"
            ? raw.component
            : undefined,
      source: typeof target?.source === "string" ? target.source : undefined,
      url,
      compactUrl: url ? formatCompactUrl(url) : undefined,
      capturedAt: typeof raw.capturedAt === "string" ? raw.capturedAt : undefined,
      path: Array.isArray(raw.path)
        ? raw.path.filter((item): item is string => typeof item === "string")
        : undefined,
      annotationCount: annotations?.length,
      firstComment: typeof first?.comment === "string" ? first.comment : undefined,
      propsPreview: props
        ? Object.entries(props)
            .slice(0, 4)
            .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
            .join(", ")
        : undefined,
    };
  } catch {
    return null;
  }
}

export function DiagnosticDialog({
  open,
  title,
  content,
  darkMode,
  onClose,
}: DiagnosticDialogProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  const summary = useMemo(() => parseDiagnosticSummary(content), [content]);

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(content).then(
        () => setCopied(true),
        () => setCopied(true),
      );
    } else {
      setCopied(true);
    }
  };

  const actions: ActionDescriptor[] = [
    {
      id: "copy-diagnostic",
      label: copied ? "已复制" : "复制诊断",
      ariaLabel: "复制诊断 JSON",
      icon: <IconCopyAnimated size={15} copied={copied} />,
      priority: "primary",
      tone: "primary",
      onSelect: handleCopy,
    },
  ];

  return (
    <DialogShell
      open={open}
      title={title}
      badge={summary?.schema}
      theme={darkMode ? "dark" : "light"}
      width="lg"
      closeLabel="关闭预览"
      onClose={onClose}
      actions={actions}
    >
      <div className={styles.diagnosticBody}>
        {summary ? (
          <>
            <dl className={styles.summaryGrid}>
              {summary.component && (
                <div className={styles.summaryItem}>
                  <dt>组件</dt>
                  <dd className={styles.monoValue}>{summary.component}</dd>
                </div>
              )}
              {summary.source && (
                <div className={styles.summaryItem}>
                  <dt>源码</dt>
                  <dd className={styles.monoValue}>{summary.source}</dd>
                </div>
              )}
              {summary.compactUrl && (
                <div className={styles.summaryItem}>
                  <dt>页面</dt>
                  <dd title={summary.url}>{summary.compactUrl}</dd>
                </div>
              )}
              {typeof summary.annotationCount === "number" && (
                <div className={styles.summaryItem}>
                  <dt>批注</dt>
                  <dd>
                    {summary.annotationCount} 条
                    {summary.firstComment ? ` · ${summary.firstComment}` : ""}
                  </dd>
                </div>
              )}
              {summary.path && summary.path.length > 0 && (
                <div className={`${styles.summaryItem} ${styles.summaryItemWide}`}>
                  <dt>组件路径</dt>
                  <dd className={styles.monoValue}>{summary.path.join(" › ")}</dd>
                </div>
              )}
              {summary.propsPreview && (
                <div className={`${styles.summaryItem} ${styles.summaryItemWide}`}>
                  <dt>Props</dt>
                  <dd className={styles.monoValue}>{summary.propsPreview}</dd>
                </div>
              )}
            </dl>

            <details className={styles.rawDetails}>
              <summary className={styles.rawSummary}>查看原始 JSON</summary>
              <pre className={styles.code}>{content}</pre>
            </details>
          </>
        ) : (
          <pre className={styles.code}>{content}</pre>
        )}
      </div>
    </DialogShell>
  );
}
