import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Copy, ExternalLink, Link2, RefreshCw, Send } from "lucide-react";
import { Action, addressKey } from "../catalog.jsx";
import { Checkbox } from "../design-system/index.ts";
import { BeforeAfterCompare } from "./before-after.jsx";
import { copyTextToClipboard } from "./clipboard.js";
import { FeedbackDelivery } from "./delivery.js";

const statusLabels = {
  unbound: "未绑定应用",
  queued: "排队中",
  dispatched: "已投递",
  running: "处理中",
  review: "等待审查",
  blocked: "需要补充",
  resolved: "已确认解决",
  failed: "处理失败",
};

function pollInterval(query) {
  if (typeof window !== "undefined" && window.location?.protocol !== "chrome-extension:" && typeof EventSource === "function") {
    return false;
  }
  const result = query.state.data;
  if (!result) return false;
  return ["queued", "dispatched", "running"].includes(result.task?.status) ? 4000 : false;
}

function extractBeforeImages(editor) {
  const images = [];
  const seen = new Set();
  const add = (url, label) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    images.push({ url, label });
  };
  for (const child of editor.snapshot?.children ?? []) {
    if (child.kind === "image" && child.address) {
      const key = addressKey(child.address);
      add(`/api/v1/library/resources/${key}.png`, child.title || `#${key}`);
    }
  }
  for (const ev of editor.savedEvidence ?? []) {
    if (ev.kind === "image" && ev.data?.content) {
      add(`data:${ev.data.mimeType || "image/png"};base64,${ev.data.content}`, ev.data.name || "原图");
    }
  }
  return images;
}

export function DeliveryPanel({ editor, defaultOpen = true, onOpenRouting }) {
  const delivery = FeedbackDelivery.for(editor);
  if (!delivery) return null;
  return (
    <Dispatch
      key={delivery.stamp}
      delivery={delivery}
      defaultOpen={defaultOpen}
      onOpenRouting={onOpenRouting}
      beforeImages={extractBeforeImages(editor)}
      draft={editor.hasDraft || editor.stale}
      displayedReplies={editor.snapshot?.replies ?? editor.snapshot?.children?.flatMap((child) => child.replies ?? []) ?? []}
    />
  );
}

function Dispatch({ delivery, draft, displayedReplies, beforeImages, defaultOpen, onOpenRouting }) {
  const cache = useQueryClient();
  const [expanded, setExpanded] = useState(null);
  const [sharing, setSharing] = useState({ images: true, react: true });
  const [continuation, setContinuation] = useState(null);
  const [continuationOpen, setContinuationOpen] = useState(false);
  const [handoffState, setHandoffState] = useState("idle");
  const [handoffError, setHandoffError] = useState("");
  const receiptFilter = { queryKey: delivery.key, exact: true };
  const decision = useMutation({
    mutationFn: (input) => delivery.decide(input),
    onMutate: () => cache.cancelQueries(receiptFilter),
    onSuccess: (result) => {
      cache.setQueryData(delivery.key, result);
      void cache.invalidateQueries({ queryKey: ["catalog"] });
      setContinuation(null);
      setContinuationOpen(false);
    },
    onError: () => cache.invalidateQueries(receiptFilter),
  });
  const receipt = useQuery({
    queryKey: delivery.key,
    queryFn: () => delivery.receipt(),
    refetchInterval: decision.isPending ? false : pollInterval,
    retry: false,
  });
  const result = receipt.data;
  const task = result?.task;
  const open = expanded ?? (result ? defaultOpen : false);
  const review = useQuery({
    queryKey: [...delivery.key, "scope", sharing],
    queryFn: () => delivery.review(sharing),
    enabled: open && !draft && receipt.isSuccess && !receipt.data,
    retry: false,
  });
  const send = useMutation({
    mutationFn: (approved) => approved.send(),
    onSuccess: (next) => {
      cache.setQueryData(delivery.key, next);
      void cache.invalidateQueries({ queryKey: ["catalog"] });
      setExpanded(true);
    },
    onError: () => cache.invalidateQueries(receiptFilter),
  });
  const preview = review.data;
  const replies = result?.replies ?? [];
  const artifacts = result?.artifacts ?? [];
  const problem = decision.error ?? send.error ?? receipt.error ?? (open && !result && review.error);
  const note = continuation?.round === task?.round ? continuation?.note ?? "" : "";
  const canContinue = task?.status === "review" || task?.status === "blocked";
  const showContinuation = continuationOpen || task?.status === "blocked";
  const canRetry = ["failed", "dispatched", "running"].includes(task?.status) || (task?.status === "queued" && Boolean(task?.paused));
  const canResetSession = ["failed", "dispatched", "running", "blocked"].includes(task?.status);
  const busy = receipt.isFetching || decision.isPending || send.isPending;
  const status = task
    ? `${statusLabels[task.status] ?? task.status} · 第 ${task.round} 轮 · ${replies.length} 条回复`
    : replies.length
      ? `Agent 已回复 · ${replies.length} 条`
      : "已提交 · 等待派发";

  function decide(action, feedbackId) {
    decision.mutate({ round: task.round, action, note: action === "continue" ? note.trim() : "", ...(feedbackId ? { feedbackId } : {}) });
  }
  async function copyHandoff() {
    if (!result?.id) return;
    setHandoffState("loading");
    setHandoffError("");
    try {
      const response = await fetch(`/api/v1/opencode/handoff/${encodeURIComponent(result.id)}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message ?? "无法生成外部 Agent 任务包");
      await copyTextToClipboard(payload.value.prompt);
      setHandoffState("copied");
      window.setTimeout(() => setHandoffState("idle"), 2000);
    } catch (error) {
      setHandoffState("idle");
      setHandoffError(error.message || "复制任务包失败");
    }
  }
  function toggle(field) {
    send.reset();
    setSharing((current) => ({ ...current, [field]: !current[field] }));
  }

  return (
    <section className={`dispatch ${task?.status ? `dispatch-status-${task.status}` : ""}`} aria-label="Agent 交付">
      <div className="dispatch-line">
        {result ? (
          <>
            <Action aria-expanded={open} onClick={() => setExpanded(!open)}>
              <span aria-live="polite">{status}</span>
              <ChevronDown size={14} aria-hidden="true" />
            </Action>
            {task?.paused && <strong className="dispatch-paused">派发已暂停</strong>}
            <span className="dispatch-id">提交编号 {result.id}</span>
            {task?.sessionUrl && (
              <a className="dispatch-session-link" href={task.sessionUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={13} aria-hidden="true" />打开 OpenCode 会话
              </a>
            )}
            {task && (
              <Action
                disabled={busy || handoffState === "loading"}
                title="复制完整半结构化任务包（含反馈内容、按需指南与平台回写协议），可直接交给 Claude Code / Cursor / Codex 等外部 Agent"
                onClick={() => void copyHandoff()}
              >
                {handoffState === "copied" ? <Check size={13} /> : <Copy size={13} />}
                {handoffState === "copied" ? "已复制任务包" : "复制 Agent 任务包"}
              </Action>
            )}
          </>
        ) : (
          <>
            <Action
              disabled={draft || receipt.isPending || send.isPending}
              aria-expanded={open}
              onClick={() => { send.reset(); setExpanded(!open); }}
            >
              <Send size={14} />{open ? "收起发送预览" : "发送给 Agent"}
            </Action>
            <span>{draft ? "请先保存草稿" : receipt.isPending ? "查询交付状态…" : receipt.error ? "交付状态未知" : "此版本未发送"}</span>
          </>
        )}
        {(result || problem) && (
          <Action
            disabled={busy}
            onClick={() => {
              decision.reset();
              send.reset();
              void receipt.refetch();
              if (!result && open && review.isError) void review.refetch();
            }}
          >
            <RefreshCw size={13} />刷新状态
          </Action>
        )}
      </div>
      {decision.isPending && <span role="status">正在提交审查操作…</span>}
      {handoffError && <p role="alert">{handoffError}</p>}
      {problem && <p role="alert">{problem.message}</p>}
      {open && result && (
        <div className="dispatch-details">
          {task && (
            <>
              {(task.application || task.destination) && (
                <p className="dispatch-route">
                  {task.application && `${task.application.displayName} · ${task.application.appId}${task.application.projectId ? `/${task.application.projectId}` : ""}`}
                  {task.application && task.destination && "  /  "}
                  {task.destination && `${task.destination.projectName} · ${task.destination.agentName} · ${task.destination.workingDirectory}`}
                </p>
              )}
              {task.note && (
                <div className="dispatch-entry">
                  <strong>你的补充要求</strong>
                  <p>{task.note}</p>
                </div>
              )}
              {task.progress && task.status !== "review" && task.status !== "resolved" && <p role="status">{task.progress}</p>}
              {task.stalled && (
                <p role="alert">任务已超过 15 分钟无进度更新，可能已停滞。可查看 OpenCode 会话或点击下方「重建会话并重派」。</p>
              )}
              {task.summary && (
                <div className="dispatch-entry dispatch-summary">
                  <strong>第 {task.round} 轮处理摘要</strong>
                  <p>{task.summary}</p>
                </div>
              )}
              {task.lastError && <p role="alert">{task.lastError}</p>}
            </>
          )}
          <BeforeAfterCompare beforeImages={beforeImages} artifacts={artifacts} />
          <DeliveryReplies
            replies={replies}
            displayedReplies={displayedReplies}
            itemDecisions={task?.itemDecisions}
            canToggleItem={Boolean(task && ["review", "resolved"].includes(task.status))}
            busy={busy}
            onToggleItem={(feedbackId, resolved) => decide(resolved ? "reopen_item" : "resolve_item", feedbackId)}
          />
          {task?.status === "unbound" && (
            <div className="dispatch-line">
              {onOpenRouting && (
                <Action className="catalog-button catalog-primary" onClick={() => onOpenRouting(task.application)}>
                  <Link2 size={14} />去配置应用绑定
                </Action>
              )}
              {task.application && (
                <Action disabled={busy} onClick={() => decide("dispatch")}>
                  已绑定，立即派发
                </Action>
              )}
            </div>
          )}
          {canContinue && (
            <div className="dispatch-actions">
              {task.status === "review" && (
                <div className="dispatch-line">
                  <Action className="catalog-button catalog-primary" disabled={busy} onClick={() => decide("resolve")}>
                    <Check size={14} />确认已解决
                  </Action>
                  <button
                    type="button"
                    className="catalog-button"
                    disabled={busy}
                    aria-expanded={showContinuation}
                    onClick={() => setContinuationOpen((value) => !value)}
                  >
                    要求继续处理
                  </button>
                </div>
              )}
              {showContinuation && (
                <>
                  <label className="dispatch-entry">
                    补充要求
                    <textarea
                      rows={2}
                      maxLength={10000}
                      disabled={decision.isPending}
                      placeholder="说明需要 Agent 继续处理的内容"
                      value={note}
                      onChange={(event) => setContinuation({ round: task.round, note: event.target.value })}
                    />
                  </label>
                  <div className="dispatch-line">
                    <Action className="catalog-button catalog-primary" disabled={busy || !note.trim()} onClick={() => decide("continue")}>
                      发送补充要求
                    </Action>
                  </div>
                </>
              )}
            </div>
          )}
          {(canRetry || canResetSession) && (
            <div className="dispatch-line">
              {canRetry && (
                <Action disabled={busy} onClick={() => decide("retry")}>
                  {task.status === "failed" ? "重试" : "重新派发新一轮"}
                </Action>
              )}
              {canResetSession && (
                <Action
                  disabled={busy}
                  title="清空当前项目的主控会话绑定并新建独立 OpenCode 会话重新派发"
                  onClick={() => decide("reset_session")}
                >
                  重建会话并重派
                </Action>
              )}
            </div>
          )}
          <time dateTime={result.createdAt}>{new Date(result.createdAt).toLocaleString()} · 已提交到本机控制中心</time>
        </div>
      )}
      {open && !result && !draft && (
        <div className="dispatch-details">
          <strong>发送 #{delivery.id} 的已保存版本到本机控制中心</strong>
          <div className="dispatch-line">
            <label><Checkbox checked={sharing.images} disabled={send.isPending} onChange={() => toggle("images")} />图片和文件</label>
            <label><Checkbox checked={sharing.react} disabled={send.isPending} onChange={() => toggle("react")} />React 诊断</label>
          </div>
          <span>只发送此反馈内的内容。其他素材的引用不会随附。</span>
          {review.isPending && <span role="status">正在核对发送范围…</span>}
          {preview && (
            <>
              <strong>{preview.feedback.length} 条批注 · {preview.attachments.length} 个附件</strong>
              {preview.attachments.map(({ name, size }, index) => (
                <span key={index}>{name} · {Math.ceil(size / 1024)} KB</span>
              ))}
              <pre>{preview.markdown}</pre>
              <div className="dispatch-line">
                <Action
                  className="catalog-button catalog-primary"
                  disabled={send.isPending || receipt.isFetching || receipt.isError || review.isFetching || review.isError}
                  onClick={() => send.mutate(preview)}
                >
                  {send.isPending ? "正在提交…" : "确认发送"}
                </Action>
                <Action disabled={send.isPending} onClick={() => { send.reset(); setExpanded(false); }}>取消</Action>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

function DeliveryReplies({ replies, displayedReplies, itemDecisions = {}, canToggleItem = false, busy = false, onToggleItem }) {
  const visible = replies.filter((reply) => !displayedReplies.some((item) =>
    item.id === reply.id && item.requestId === reply.requestId));
  if (!visible.length) return null;
  const groups = new Map();
  for (const reply of visible) {
    const round = reply.round ?? 1;
    if (!groups.has(round)) groups.set(round, []);
    groups.get(round).push(reply);
  }
  const rounds = [...groups.keys()].sort((a, b) => b - a);
  const latest = rounds[0];
  return (
    <>
      {rounds.map((round) => {
        const list = groups.get(round);
        const content = list.map((reply) => {
          const itemResolved = reply.feedbackId && itemDecisions?.[reply.feedbackId] === "resolved";
          return (
            <div key={reply.requestId} className="dispatch-entry dispatch-reply">
              <div className="dispatch-line">
                <span>
                  {reply.round && `第 ${reply.round} 轮 · `}Agent 回复{reply.feedbackId && ` #${reply.feedbackId}`}
                  {itemResolved && " · 已验收"}
                </span>
                {canToggleItem && round === latest && reply.feedbackId && onToggleItem && (
                  <Action disabled={busy} onClick={() => onToggleItem(reply.feedbackId, itemResolved)}>
                    {itemResolved ? "撤销验收" : "标记已验收"}
                  </Action>
                )}
              </div>
              <p>{reply.body}</p>
            </div>
          );
        });
        if (rounds.length === 1 || round === latest) return <div key={round} className="dispatch-round-group">{content}</div>;
        return (
          <details key={round} className="dispatch-round-history">
            <summary>第 {round} 轮历史回复（{list.length} 条）</summary>
            <div className="dispatch-round-group">{content}</div>
          </details>
        );
      })}
    </>
  );
}
