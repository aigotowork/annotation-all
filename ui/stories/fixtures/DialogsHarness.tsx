/** @aiPurpose Demonstrate cross-page scope and evidence consent without external effects. */
import React from "react";
import { useState } from "react";
import { ShareFeedbackDialog } from "../../overlay/dialogs/ShareFeedbackDialog";
import { DiagnosticDialog } from "../../overlay/dialogs/DiagnosticDialog";
import { ToolbarOverlay } from "../../overlay/toolbar/ToolbarOverlay";
import { useToolbar } from "./ToolbarHarness";
import { SampleHostPage } from "./SampleHostPage";

export const diagnosticPayload = JSON.stringify({ schema: "react-diagnostic/v1", url: "https://operations.example/orders", capturedAt: "2026-12-07T10:24:00+08:00", target: { component: "OrderRow", source: "src/orders/OrderRow.tsx:24", props: { orderId: "20261207-081", status: "pending" } }, path: ["OrderList", "OrderPortal", "OrderRow"], annotations: [{ id: 1, comment: "请增加状态与订单信息之间的间距。" }] }, null, 2);

/** @aiPurpose Compose local workspace review and evidence opt-in dialogs. @aiUsage Use initial to inspect a state; journey exposes toolbar entry points. */
export function DialogsHarness({ initial = "none", journey = false, content = diagnosticPayload }: { initial?: "none" | "share" | "diagnostic" | "review"; journey?: boolean; content?: string }) {
  const [dialog, setDialog] = useState(initial);
  const toolbar = useToolbar({ rootId: "122", pageCount: 2 });
  const policy = { react: toolbar.model.settings.includeReact, images: toolbar.model.settings.includeImages };
  const handleOpenSend = () => {
    if (toolbar.model.settings.confirmBeforeSend) {
      setDialog("share");
      return;
    }
    toolbar.setNotice(`已直接发送 · 图片和文件 ${policy.images ? "包含" : "不含"} · React 诊断 ${policy.react ? "包含" : "不含"} · fixture only，未发送`);
  };
  return <><SampleHostPage />
    {journey && <><ToolbarOverlay model={toolbar.model} actions={{ ...toolbar.actions, onOpenDraft: () => setDialog("review"), onFinish: () => setDialog("review"), onOpenSend: handleOpenSend }} />
      <div data-story-harness="true" hidden={dialog !== "none"}><button className="story-diagnostics" onClick={() => setDialog("diagnostic")}>React Diagnostic Preview</button></div></>}
    <ShareFeedbackDialog open={dialog === "share" || dialog === "review"} sending={dialog === "share"}
      policy={policy}
      onSave={() => { setDialog("none"); toolbar.setNotice("已请求保存全部页面 · fixture only，未发布或创建新编号"); }}
      darkMode={toolbar.model.darkMode} onClose={() => setDialog("none")}
      workspace={{ rootId: "122", currentUrl: "https://operations.example/orders", addresses: {
        previous: { rootId: "122", localPath: ["1"] }, current: { rootId: "122", localPath: ["2"] },
      }, pages: [
        { url: "https://operations.example/customers", title: "客户列表", annotations: [{ id: "previous", comment: "上一页面尚未提交的客户批注" }], screenshots: [], strokes: 0, blocks: 0 },
        { url: "https://operations.example/orders", title: "订单列表", annotations: [{ id: "current", comment: "请增加订单状态间距" }], screenshots: [], strokes: 0, blocks: 0 },
      ] }}
      onConfirm={options => { setDialog("none"); toolbar.setNotice(`已确认发送 · 图片和文件 ${options.images ? "包含" : "不含"} · React 诊断 ${options.react ? "包含" : "不含"} · fixture only，未发送`); }} />
    <DiagnosticDialog open={dialog === "diagnostic"} title="元素详细信息 · OrderRow" content={content} darkMode={toolbar.model.darkMode} onClose={() => setDialog("none")} />
    {toolbar.notice && <output data-story-harness="true" className="story-notice">{toolbar.notice}</output>}
  </>;
}
