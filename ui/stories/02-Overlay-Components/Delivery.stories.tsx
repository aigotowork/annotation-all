import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { useRef, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DeliveryPanel } from "../../library/delivery.jsx";
import css from "../../library/delivery.css?inline";
import catalog from "../../catalog.css?inline";
import "../fixtures/resource-fixtures.css";

const progress = {
  unbound: "未绑定应用 订单管理 (com.example.orders)",
  dispatched: "已投递至主控会话，等待进度",
  queued: "等待主控 Agent 接收",
  running: "主控已委派前端 Agent 检查订单列表的间距。",
  blocked: "请确认移动端需要保留的最小间距。",
  review: "等待用户审查",
  resolved: "用户已确认解决",
  failed: "派发失败",
};
const sampleAfterSvg = "data:image/svg+xml," + encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='320' height='180' viewBox='0 0 320 180'><rect width='320' height='180' fill='#111827'/><rect x='20' y='24' width='280' height='36' rx='8' fill='#1f2937'/><rect x='20' y='74' width='180' height='22' rx='6' fill='#2563eb'/><text x='32' y='89' fill='#fff' font-size='12' font-family='sans-serif'>After Fix · Verified 12px Gap</text></svg>",
);
type State = "saved" | "draft" | "waiting" | "reply" | "offline" | "stalled" | keyof typeof progress;
function DeliveryStory({ state }: { state: State }) {
  const [cache] = useState(() => new QueryClient());
  const initialStatus = state === "stalled" ? "running" : state;
  const current = useRef({ status: initialStatus, round: state === "review" ? 2 : 1, note: "" });
  function receipt() {
    const { status, round, note } = current.current;
    const complete = status === "review" || status === "resolved";
    return {
      id: "ORD164",
      createdAt: "2026-12-12T12:00:00Z",
      replies: complete ? [
        ...(round > 1 ? [{ round: 1, feedbackId: "164.1", requestId: "r0", body: "第 1 轮已调整桌面端间距。" }] : []),
        { round, feedbackId: "164.1", requestId: "r1", body: "订单状态和操作按钮之间已留出 12px。" },
      ] : [],
      artifacts: complete ? [{
        round,
        feedbackId: "164.1",
        hash: "a".repeat(64),
        name: "orders-after.png",
        mimeType: "image/png",
        caption: "修复后订单列表间距与对齐验证",
        size: 18420,
        createdAt: "2026-12-12T12:05:00Z",
        url: sampleAfterSvg,
      }] : [],
      task: {
        status,
        round,
        note,
        stalled: state === "stalled" && status === "running",
        application: { appId: "com.example.orders", projectId: "", displayName: "订单管理" },
        destination: status === "unbound" ? null : { projectName: "orders", agentName: "Build", workingDirectory: "/work/orders" },
        sessionId: status === "unbound" ? undefined : "ses_123456789012",
        sessionUrl: status === "unbound" ? undefined : "http://127.0.0.1:49374/session/ses_123456789012",
        progress: progress[status as keyof typeof progress],
        summary: complete ? "已统一订单列表的行间距，桌面和移动端的布局测试均通过。" : "",
        lastError: status === "failed" ? "无法连接 OpenCode 服务" : "",
      },
    };
  }
  const address = { rootId: "164", localPath: [] };
  const observation = {
    snapshot: { address, stamp: "revision-1" },
    delivery: async () => {
      if (state === "offline") throw new Error("无法连接素材服务器");
      if (state === "stalled" || state in progress) return receipt();
      return state === "waiting" || state === "reply" ? {
        id: "review164", createdAt: "2026-12-12T12:00:00Z",
        replies: state === "reply" ? [{ requestId: "r1", body: "已修正订单间距" }] : [],
      } : null;
    },
    agentTaskDecision: async ({ action, note }: { action: string; note: string }) => {
      current.current = action === "resolve" ? { ...current.current, status: "resolved" }
        : { status: "queued", round: current.current.round + 1, note };
      return receipt();
    },
    previewSubmission: async ({ images }: { images: boolean }) => ({ feedback: [{}], markdown: "订单状态间距太小", attachments: images ? [{ name: "订单.png", size: 12000 }] : [] }),
    submit: async () => ({ id: "demo164", createdAt: "2026-12-12T12:00:00Z", replies: [] }),
  };
  return <QueryClientProvider client={cache}><div className="resource-fixture">
    <style>{`@scope (.resource-fixture) {${catalog}\n${css}}`}</style>
    <DeliveryPanel defaultOpen={state === "stalled" || state in progress} onOpenRouting={() => {}} editor={{ address, observation, resource: { kind: "annotation" }, hasDraft: state === "draft" }} />
  </div></QueryClientProvider>;
}
const meta = { component: DeliveryStory } satisfies Meta<typeof DeliveryStory>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Saved: Story = { args: { state: "saved" }, play: async ({ canvas }) => {
  await expect(await canvas.findByText("此版本未发送")).toBeVisible();
} };
export const Draft: Story = { args: { state: "draft" }, play: async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: "发送给 Agent" })).toBeDisabled();
} };
export const Unbound: Story = { args: { state: "unbound" }, play: async ({ canvas }) => {
  await expect(await canvas.findByRole("button", { name: "去配置应用绑定" })).toBeVisible();
  await expect(canvas.getByRole("button", { name: "复制 Agent 任务包" })).toBeVisible();
} };
export const Waiting: Story = { args: { state: "waiting" } };
export const Reply: Story = { args: { state: "reply" } };
export const Offline: Story = { args: { state: "offline" } };
export const Queued: Story = { args: { state: "queued" } };
export const Dispatched: Story = { args: { state: "dispatched" } };
export const Running: Story = { args: { state: "running" } };
export const Stalled: Story = { args: { state: "stalled" }, play: async ({ canvas }) => {
  await expect(await canvas.findByText(/可能已停滞/)).toBeVisible();
  await expect(canvas.getByRole("button", { name: "重建会话并重派" })).toBeEnabled();
} };
export const Blocked: Story = { args: { state: "blocked" }, play: async ({ canvas, userEvent }) => {
  await userEvent.type(await canvas.findByRole("textbox", { name: "补充要求" }), "最少 12px");
  await expect(canvas.getByRole("button", { name: "发送补充要求" })).toBeEnabled();
  await expect(canvas.queryByRole("button", { name: "确认已解决" })).not.toBeInTheDocument();
} };
export const Review: Story = { args: { state: "review" }, play: async ({ canvas, userEvent }) => {
  await expect(await canvas.findByRole("button", { name: "确认已解决" })).toBeEnabled();
  await expect(canvas.getByText(/Agent 验证截图/)).toBeVisible();
  await expect(canvas.getByText(/第 1 轮历史回复/)).toBeVisible();
  await userEvent.click(canvas.getByRole("button", { name: "要求继续处理" }));
  await expect(canvas.getByRole("button", { name: "发送补充要求" })).toBeDisabled();
} };
export const Resolved: Story = { args: { state: "resolved" } };
export const Failed: Story = { args: { state: "failed" } };
