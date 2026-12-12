import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, RefreshCw } from "lucide-react";
import { Action } from "../catalog.jsx";
import { Checkbox } from "../design-system/index.ts";
import { FeedbackDelivery } from "./delivery.js";

export function DeliveryPanel({ editor }) {
  const delivery = FeedbackDelivery.for(editor);
  if (!delivery) return null;
  return <Dispatch key={delivery.stamp} delivery={delivery} draft={editor.hasDraft || editor.stale}
    displayedReplies={editor.snapshot?.replies ?? editor.snapshot?.children?.flatMap(child => child.replies ?? []) ?? []}/>;
}

function Dispatch({ delivery, draft, displayedReplies }) {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [sharing, setSharing] = useState({ images: true, react: false });
  const receipt = useQuery({ queryKey: delivery.key, queryFn: () => delivery.receipt(),
    refetchInterval: query => query.state.data ? 15000 : false, retry: false });
  const review = useQuery({ queryKey: [...delivery.key, "scope", sharing],
    queryFn: () => delivery.review(sharing), enabled: open && !draft && !receipt.data, retry: false });
  const send = useMutation({
    mutationFn: approved => approved.send(),
    onSuccess: result => cache.setQueryData(delivery.key, result),
    onError: () => cache.invalidateQueries({ queryKey: delivery.key, exact: true }),
  });
  const result = receipt.data;
  const preview = review.data;
  const replies = result?.replies ?? [];
  const problem = send.error ?? receipt.error ?? (open && review.error);
  function toggle(field) {
    send.reset();
    setSharing(current => ({ ...current, [field]: !current[field] }));
  }
  return <section className="dispatch" aria-label="Agent 交付">
    <div className="dispatch-line">
      {result ? <>
        <Action aria-expanded={open} onClick={() => setOpen(!open)}>
          {replies.length ? `Agent 已回复 · ${replies.length} 条` : "已提交 · 等待回复"}
        </Action>
        <span>提交编号 {result.id}</span>
      </> : <>
        <Action disabled={draft || receipt.isPending || send.isPending} aria-expanded={open}
          onClick={() => { send.reset(); setOpen(!open); }}>
          <Send size={14}/>{open ? "收起发送预览" : "发送给 Agent"}
        </Action>
        <span>{draft ? "请先保存草稿" : receipt.isPending ? "查询交付状态…" : receipt.error ? "交付状态未知" : "此版本未发送"}</span>
      </>}
      {(result || problem) && <Action disabled={receipt.isFetching || send.isPending} onClick={() => {
        send.reset(); void receipt.refetch(); if (review.isError) void review.refetch();
      }}><RefreshCw size={13}/>刷新状态</Action>}
    </div>
    {problem && <p role="alert">{problem.message}</p>}
    {open && result && <div className="dispatch-details">
      <time dateTime={result.createdAt}>{new Date(result.createdAt).toLocaleString()} · 已提交到本机 Agent 服务</time>
      {replies.filter(reply => !displayedReplies.some(item => item.id === reply.id && item.requestId === reply.requestId))
        .map(reply => <p key={reply.requestId}>{reply.body}</p>)}
      {displayedReplies.length > 0 && <span>对应回复已显示在批注下方。</span>}
    </div>}
    {open && !result && !draft && <div className="dispatch-details">
      <strong>发送 #{delivery.id} 的已保存版本到本机 Agent 服务</strong>
      <div className="dispatch-line">
        <label><Checkbox checked={sharing.images} disabled={send.isPending} onChange={() => toggle("images")}/>图片和文件</label>
        <label><Checkbox checked={sharing.react} disabled={send.isPending} onChange={() => toggle("react")}/>React 诊断</label>
      </div>
      <span>只发送此反馈内的内容。其他素材的引用不会随附，复制的本机链接仅在本机可用。</span>
      {review.isPending && <span role="status">正在核对发送范围…</span>}
      {preview && <>
        <strong>{preview.feedback.length} 条批注 · {preview.attachments.length} 个附件</strong>
        {preview.attachments.map(({name,size}, index) => <span key={index}>{name} · {Math.ceil(size / 1024)} KB</span>)}
        <pre>{preview.markdown}</pre>
        <div className="dispatch-line">
          <Action className="catalog-button catalog-primary" disabled={send.isPending || receipt.isFetching || receipt.isError || review.isFetching || review.isError}
            onClick={() => send.mutate(preview)}>{send.isPending ? "正在提交…" : "确认发送"}</Action>
          <Action disabled={send.isPending} onClick={() => { send.reset(); setOpen(false); }}>取消</Action>
        </div>
      </>}
    </div>}
  </section>;
}
