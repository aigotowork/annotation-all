/** @aiPurpose Manual toolbar lifecycle scenarios with optional explicit interaction checks. */
import React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { ToolbarHarness } from "../fixtures/ToolbarHarness";
import { manualPlay } from "../fixtures/manual-play";

const meta = {
  title: "03-User-Journeys/J1 Toolbar Lifecycle",
  component: ToolbarHarness,
  parameters: { docs: { description: { component: `**用户目标**：暂停、恢复并管理当前批注会话。

**前置状态**：真实工具栏已展开，默认含 3 条批注；空草稿与暂停态可从独立 Story 进入。

**操作步骤与预期（Steps）**：
1. 暂停后继续 → 工作模式禁用后恢复。
2. 调整模式、标记并收起重开 → 当前会话状态保留；窄屏次操作位于「更多操作」。

**验证边界**：Fixture 在本次挂载内保存模式与设置；截图、复制、保存仅记录意图。宿主事件拦截、浏览器捕获与持久化需集成验证。` } } },
} satisfies Meta<typeof ToolbarHarness>;
export default meta;
type Story = StoryObj<typeof meta>;

export const InteractiveLifecycle: Story = {
  parameters: { docs: { description: { story: `**用户目标**：在保留批注的前提下调整工作状态。

**前置状态**：工具栏展开、批注启用、标记可见，已有 3 条批注。

**操作步骤与预期（Steps）**：
1. 暂停批注 → 布局与画笔禁用。
2. 继续批注 → 工作模式恢复可用。
3. 隐藏标记 → 入口变为「显示标记」（窄屏先打开「更多操作」）。
4. 收起后展开 → 仍显示 3 条批注，布局入口可用。

**验证边界**：真实工具栏驱动本地内存状态；宿主页面的标记绘制与事件拦截需集成验证。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 暂停批注 → 布局与画笔禁用", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "正在批注，点击暂停" }));
      await expect(canvas.queryByRole("button", { name: "布局编辑" })).not.toBeInTheDocument();
      await userEvent.click(canvas.getByRole("button", { name: "标注工具" }));
      await expect(canvas.getByRole("button", { name: "布局编辑" })).toBeEnabled();
      await userEvent.click(canvas.getByRole("button", { name: "布局编辑" }));
      await expect(canvas.getByRole("button", { name: "布局编辑" })).toHaveAttribute("aria-pressed", "true");
    });
    await step("2. 继续批注 → 工作模式恢复可用", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "点选网页" }));
      await expect(canvas.getByRole("button", { name: "收起工具栏" })).toBeVisible();
    });
    await step("3. 隐藏标记 → 入口变为显示标记", async () => {
      const direct = canvas.queryByRole("button", { name: "隐藏标记" });
      if (direct) {
        await userEvent.click(direct);
        await expect(canvas.getByRole("button", { name: "显示标记" })).toHaveAttribute("aria-pressed", "true");
      } else {
        await userEvent.click(canvas.getByRole("button", { name: "更多操作" }));
        await userEvent.click(canvas.getByRole("menuitem", { name: "隐藏标记" }));
        await userEvent.click(canvas.getByRole("button", { name: "更多操作" }));
        await expect(canvas.getByRole("menuitem", { name: "显示标记" })).toBeVisible();
        await userEvent.keyboard("{Escape}");
      }
    });
    await step("4. 收起后展开 → 批注计数保留且布局可用", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "收起工具栏" }));
      await userEvent.click(canvas.getByRole("button", { name: "展开工具栏 3 条批注" }));
      await userEvent.click(canvas.getByRole("button", { name: "标注工具" }));
      await expect(canvas.getByRole("button", { name: "布局编辑" })).toBeEnabled();
    });
  }),
};

export const StartWithEmptyDraft: Story = {
  args: { initial: { hasContent: false, canClear: false, annotationCount: 0 } },
  parameters: { docs: { description: { story: `**用户目标**：确认空草稿可以开始工作且不会误触输出。

**前置状态**：批注数量为 0，没有可复制、发送或清除的内容。

**操作步骤与预期（Steps）**：
1. 检查输出入口 → 复制、发送不出现，清除禁用；窄屏在「更多操作」检查。
2. 点击布局编辑 → 按钮进入选中态。

**验证边界**：Fixture 只切换工具栏模式；网页点选与实际创建批注需宿主集成，评论编辑可查看 J2。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 检查空草稿 → 输出入口隐藏且清除禁用", async () => {
      await expect(canvas.queryByRole("button", { name: "复制反馈" })).not.toBeInTheDocument();
      await expect(canvas.queryByRole("button", { name: "发送反馈" })).not.toBeInTheDocument();
      const clear = canvas.queryByRole("button", { name: "清除全部标注" });
      if (clear) {
        await expect(clear).toBeDisabled();
      } else {
        await userEvent.click(canvas.getByRole("button", { name: "更多操作" }));
        await expect(canvas.queryByRole("menuitem", { name: "复制反馈" })).not.toBeInTheDocument();
        await expect(canvas.getByRole("menuitem", { name: "清除全部标注" })).toBeDisabled();
        await userEvent.keyboard("{Escape}");
      }
    });
    await step("2. 切换布局编辑 → 空草稿仍可进入工作模式", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "标注工具" }));
      await userEvent.click(canvas.getByRole("button", { name: "布局编辑" }));
      await expect(canvas.getByRole("button", { name: "布局编辑" })).toHaveAttribute("aria-pressed", "true");
    });
  }),
};

export const ResumePausedDraft: Story = {
  args: { initial: { paused: true } },
  parameters: { docs: { description: { story: `**用户目标**：恢复已有批注的暂停草稿。

**前置状态**：工具栏已暂停，保留 3 条批注，模式面板收起。

**操作步骤与预期（Steps）**：
1. 暂停时打开模式面板 → 模式仍可选择。
2. 选择布局编辑 → 直接进入布局模式。
3. 关闭模式面板 → 退出布局模式。

**验证边界**：Fixture 验证本地模式与计数保持；宿主事件恢复和草稿持久化需集成验证。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("打开并关闭设置，收起再展开仍保留暂停状态与三条批注", async () => {
      const settings = canvas.getByRole("button", { name: "设置" });
      await userEvent.click(settings);
      await expect(settings).toHaveAttribute("aria-pressed", "true");
      await waitFor(() => expect(canvas.getByRole("group", { name: "批注设置" })).toBeVisible());
      await userEvent.click(settings);
      await expect(settings).toHaveAttribute("aria-pressed", "false");
      await expect(canvas.queryByRole("group", { name: "批注设置" })).not.toBeInTheDocument();
      await userEvent.click(canvas.getByRole("button", { name: "收起工具栏", expanded: true }));
      await userEvent.click(canvas.getByRole("button", { name: "展开工具栏 3 条批注", expanded: false }));
      await expect(canvas.getByRole("button", { name: "已暂停，点击继续" })).toBeVisible();
    });
    await step("1. 暂停时打开模式面板 → 模式仍可选择", async () => {
      await expect(canvas.queryByRole("button", { name: "布局编辑" })).not.toBeInTheDocument();
      await userEvent.click(canvas.getByRole("button", { name: "标注工具" }));
      await expect(canvas.getByRole("button", { name: "布局编辑" })).toBeEnabled();
      await userEvent.click(canvas.getByRole("button", { name: "布局编辑" }));
      await expect(canvas.getByRole("button", { name: "布局编辑" })).toHaveAttribute("aria-pressed", "true");
      await expect(canvas.queryByText("已暂停", { exact: true })).not.toBeInTheDocument();
      const finish = canvas.getByRole("button", { name: "完成并保存批注" });
      await expect(finish).toBeVisible();
      await expect(finish).toHaveTextContent(/^$/);
      await expect(finish.querySelector("svg")).toBeInTheDocument();
    });
    await step("2. 关闭模式面板 → 工具面板收起", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "关闭工具面板" }));
      await expect(canvas.queryByRole("button", { name: "布局编辑" })).not.toBeInTheDocument();
    });
  }),
};
