/** @aiPurpose Distinct workspace scope review, copy intent and evidence-consent journeys. */
import React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { DialogsHarness } from "../fixtures/DialogsHarness";
import { manualPlay } from "../fixtures/manual-play";

const meta = {
  title: "03-User-Journeys/J4 Copy, Send & Diagnostics",
  component: DialogsHarness,
  args: { journey: true },
  parameters: { docs: { description: { component: `**用户目标**：配置统一的发送策略，按需直接发送或先复核跨页范围再确认发送。

**前置状态**：工具栏对应草稿 #122，包含客户与订单两页，评论地址为 122.1、122.2。默认策略为包含图片和文件、包含 React 诊断、关闭发送前确认范围。

**操作步骤与预期（Steps）**：
1. 查看全部页面后继续编辑 → 草稿身份保持。
2. 默认策略下点击发送 → 直接提交；在设置中开启「发送前确认范围」后 → 弹出只读策略摘要与跨页范围确认。
3. 查看诊断预览 → 可检查固定组件摘要与原始 JSON。

**验证边界**：Fixture 提供固定范围与诊断样本，工具栏复制、保存、发送只记录意图；真实存储、跨标签同步及代理送达需宿主集成。诊断组件的「复制诊断」会尝试系统剪贴板，场景脚本不触发该操作。` } } },
} satisfies Meta<typeof DialogsHarness>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CopySendAndInspect: Story = {
  parameters: { docs: { description: { story: `**用户目标**：验证默认直接发送，以及开启「发送前确认范围」后的弹窗确认与安全取消。

**前置状态**：草稿 #122 的工具栏可见，未打开弹窗，默认关闭「发送前确认范围」。

**操作步骤与预期（Steps）**：
1. 点击「复制反馈」（窄屏先打开「更多操作」）→ 可再次操作发送入口。
2. 点击「发送反馈」 → 按默认策略直接发送，无弹窗。
3. 在设置中开启「发送前确认范围」，再次点击「发送反馈」 → 显示「发送证据 · #122」及只读策略摘要。
4. 点击「取消」 → 发送弹窗关闭。

**验证边界**：复制与发送回调只记录 Fixture 意图，脚本检查可见入口、策略摘要与确认状态；实际剪贴板及发送队列需宿主集成。诊断预览使用独立 Story 检查。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 复制反馈 → 返回可继续操作的工具栏", async () => {
      const copy = canvas.queryByRole("button", { name: "复制反馈" });
      if (copy) {
        await userEvent.click(copy);
      } else {
        await userEvent.click(canvas.getByRole("button", { name: "更多操作" }));
        await userEvent.click(canvas.getByRole("menuitem", { name: "复制反馈" }));
      }
      await expect(canvas.getByRole("button", { name: "发送反馈" })).toBeEnabled();
    });
    await step("2. 默认关闭确认范围 → 点击发送直接提交", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "发送反馈" }));
      await expect(canvas.queryByRole("dialog")).not.toBeInTheDocument();
      await expect(canvas.getByText(/已直接发送 · 图片和文件 包含 · React 诊断 包含/)).toBeInTheDocument();
    });
    await step("3. 开启发送前确认范围 → 打开发送展示只读策略摘要", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "设置" }));
      await userEvent.click(canvas.getByRole("checkbox", { name: "发送前确认范围" }));
      await userEvent.click(canvas.getByRole("button", { name: "设置" }));
      await userEvent.click(canvas.getByRole("button", { name: "发送反馈" }));
      await expect(canvas.getByRole("heading", { name: "发送证据 · #122" })).toBeVisible();
      await expect(canvas.getByRole("note", { name: "发送策略" })).toHaveTextContent("发送策略：包含图片和文件 · 包含 React 诊断（可在设置中修改）");
    });
    await step("4. 取消发送 → 返回当前页面", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "取消发送" }));
      await expect(canvas.queryByRole("dialog")).not.toBeInTheDocument();
    });
  }),
};

export const CrossPageWorkspaceReview: Story = {
  args: { initial: "review" },
  parameters: { docs: { description: { story: `**用户目标**：复核全部页面批注并保持同一草稿身份。

**前置状态**：「全部页面批注 · #122」已打开，包含客户与订单两页及 122.1、122.2。

**操作步骤与预期（Steps）**：
1. 检查草稿与评论地址 → 两页归属同一 #122。
2. 点击「继续编辑」 → 弹窗关闭。
3. 点击工具栏 #122 · 2 页 → 重开后身份与评论地址保持。
4. 手动点击「保存」（可访问名称「保存全部页面」）→ 只记录本地请求。

**验证边界**：范围为固定 Fixture 输入；跨标签同步、发布、新编号分配及持久化需宿主集成。页面链接指向外部示例站点。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 检查草稿与评论地址 → 两页归属同一编号", async () => {
      await expect(canvas.getByRole("heading", { name: "全部页面批注 · #122" })).toBeVisible();
      await expect(canvas.getByText("122.1", { exact: true })).toBeVisible();
      await expect(canvas.getByText("122.2", { exact: true })).toBeVisible();
    });
    await step("2. 继续编辑 → 范围弹窗关闭", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "继续编辑" }));
      await expect(canvas.queryByRole("dialog")).not.toBeInTheDocument();
    });
    await step("3. 重开全部页面 → 草稿身份与范围保持", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "查看全部页面批注 #122 · 2 页" }));
      await expect(canvas.getByRole("heading", { name: "全部页面批注 · #122" })).toBeVisible();
      await expect(canvas.getByText("122.1", { exact: true })).toBeVisible();
      await expect(canvas.getByText("122.2", { exact: true })).toBeVisible();
    });
  }),
};

export const SendWithExplicitEvidenceConsent: Story = {
  args: { initial: "none" },
  parameters: { docs: { description: { story: `**用户目标**：在设置中调整发送策略，并在范围确认弹窗中核对策略后发送。

**前置状态**：工具栏可见，默认包含图片和文件、包含 React 诊断、关闭发送前确认范围。

**操作步骤与预期（Steps）**：
1. 打开设置，关闭「包含图片和文件」，开启「发送前确认范围」。
2. 点击「发送反馈」 → 弹窗展示只读策略摘要「不含图片和文件 · 包含 React 诊断」。
3. 点击「发送」（可访问名称「确认发送」）→ 弹窗关闭，回调记录策略。
4. 再次点击「发送反馈」 → 弹窗沿用设置中的当前策略。

**验证边界**：Fixture 记录确认策略，脚本验证设置持久化与弹窗摘要；真实排队、证据采集、保存和送达需宿主集成。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 在设置中调整发送策略 → 关闭图片、开启发送前确认", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "设置" }));
      const includeImages = canvas.getByRole("checkbox", { name: "包含图片和文件" });
      const confirmBeforeSend = canvas.getByRole("checkbox", { name: "发送前确认范围" });
      await expect(includeImages).toBeChecked();
      await expect(confirmBeforeSend).not.toBeChecked();
      await userEvent.click(includeImages);
      await userEvent.click(confirmBeforeSend);
      await userEvent.click(canvas.getByRole("button", { name: "设置" }));
    });
    await step("2. 打开发送 → 核对只读策略摘要并确认发送", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "发送反馈" }));
      await expect(canvas.getByRole("note", { name: "发送策略" })).toHaveTextContent("发送策略：不含图片和文件 · 包含 React 诊断（可在设置中修改）");
      await userEvent.click(canvas.getByRole("button", { name: "确认发送" }));
      await expect(canvas.queryByRole("dialog")).not.toBeInTheDocument();
      await expect(canvas.getByText(/已确认发送 · 图片和文件 不含 · React 诊断 包含/)).toBeInTheDocument();
    });
    await step("3. 重开发送 → 保持设置中的发送策略", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "发送反馈" }));
      await expect(canvas.getByRole("note", { name: "发送策略" })).toHaveTextContent("发送策略：不含图片和文件 · 包含 React 诊断（可在设置中修改）");
    });
  }),
};

export const InspectDiagnosticBeforeSharing: Story = {
  args: { initial: "diagnostic" },
  parameters: { docs: { description: { story: `**用户目标**：先复核诊断内容，再按当前策略直接发送反馈。

**前置状态**：OrderRow 的诊断预览已打开，摘要可见，原始 JSON 默认折叠。

**操作步骤与预期（Steps）**：
1. 检查摘要并展开「查看原始 JSON」→ 显示固定诊断样本。
2. 点击「关闭预览」→ 返回页面。
3. 点击「发送反馈」→ 按默认策略直接发送，包含 React 诊断。

**验证边界**：内容为 Fixture 固定 JSON，未读取宿主 Fiber；真实诊断采集与发送需集成验证。「复制诊断」尝试系统剪贴板，脚本不点击。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 展开原始 JSON → 固定诊断样本可见", async () => {
      await expect(canvas.getByRole("dialog")).toBeVisible();
      await userEvent.click(canvas.getByText("查看原始 JSON", { exact: true }));
      await expect(canvas.getByText(/"schema": "react-diagnostic\/v1"/)).toBeVisible();
    });
    await step("2. 关闭预览 → 返回当前页面", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "关闭预览" }));
      await expect(canvas.queryByRole("dialog")).not.toBeInTheDocument();
    });
    await step("3. 直接发送 → 按默认策略包含 React 诊断", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "发送反馈" }));
      await expect(canvas.getByText(/已直接发送 · 图片和文件 包含 · React 诊断 包含/)).toBeInTheDocument();
    });
  }),
};
