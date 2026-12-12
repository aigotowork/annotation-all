/** @aiPurpose Manual nested-layout, scoped canvas and target-comment scenarios. */
import React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { LayoutHarness } from "../fixtures/LayoutHarness";
import { manualPlay } from "../fixtures/manual-play";

const meta = {
  title: "03-User-Journeys/J3 Nested Layout & Wireframe",
  component: LayoutHarness,
  parameters: { docs: { description: { component: `**用户目标**：在嵌套容器中编辑布局并切换线框检查。

**前置状态**：真实 LayoutOverlay 连接 LayoutDraftAdapter，草稿含页面元素、「区块」容器及「按钮」子项。

**操作步骤与预期（Steps）**：
1. 进入「区块」编辑子项后返回 → 草稿父子关系保留。
2. 切换「线框 / 页面」 → 同一草稿切换展示模式。
3. 添加区块批注 → 批注写入当前 LayoutDraft。

**验证边界**：真实领域草稿在本地内存更新，刷新重置；选取页面元素只记录请求，源网页修改与发布需宿主集成。` } } },
} satisfies Meta<typeof LayoutHarness>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ActiveNestedCanvas: Story = {
  parameters: { docs: { description: { story: `**用户目标**：检查同一嵌套草稿在线框和页面中的展示。

**前置状态**：页面模式，「区块」包含「按钮」，当前选中区块。

**操作步骤与预期（Steps）**：
1. 检查页面模式并点击「线框」 → 线框按钮选中。
2. 点击「页面」 → 线框按钮取消选中。
3. 手动进入「区块」、移动「按钮」后返回 → 父子关系与局部编辑保留。

**验证边界**：脚本验证真实模式切换，拖动与范围导航按手动步骤检查；草稿仅在本地内存，宿主发布与源网页修改需集成验证。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 切换线框 → 线框模式选中", async () => {
      const toggle = await canvas.findByRole("button", { name: "线框" });
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await userEvent.click(toggle);
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
    });
    await step("2. 返回页面 → 线框模式取消选中", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "页面" }));
      await expect(canvas.getByRole("button", { name: "线框" })).toHaveAttribute("aria-pressed", "false");
    });
  }),
};

export const TargetNotePopoverOpen: Story = {
  args: { noteOpen: true },
  parameters: { docs: { description: { story: `**用户目标**：为区块记录布局意图。

**前置状态**：「区块」的新建批注卡已打开，草稿包含「按钮」子项。

**操作步骤与预期（Steps）**：
1. 输入布局意图 → 输入框显示文字。
2. 点击「添加」 → 评论卡关闭。
3. 手动从「区块」批注入口重开 → 已提交文字保留，可用「保存」更新。

**验证边界**：评论由真实适配器写入本地 LayoutDraft；脚本检查输入与关闭，重开按手动步骤检查，素材发布需宿主集成。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 输入布局意图 → 显示待提交文字", async () => {
      const input = await canvas.findByRole("textbox", { name: "添加批注：区块" });
      await userEvent.type(input, "容器内按钮保持对齐");
      await expect(input).toHaveValue("容器内按钮保持对齐");
    });
    await step("2. 添加批注 → 评论卡关闭", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "添加" }));
      await waitFor(() => expect(canvas.queryByRole("textbox", { name: "添加批注：区块" })).not.toBeInTheDocument());
    });
  }),
};

export const WireframeCanvas: Story = {
  args: { wireframe: true },
  parameters: { docs: { description: { story: `**用户目标**：在线框模式中调整布局并返回页面。

**前置状态**：线框模式已启用，草稿含「区块」与「按钮」。

**操作步骤与预期（Steps）**：
1. 手动选择并拖动区块或添加占位区块 → 草稿布局更新。
2. 点击「页面」 → 返回页面模式，区块仍属于原草稿。

**验证边界**：真实布局编辑写入内存领域草稿；本 Story 按手动步骤检查，保存、导出与宿主页面改动需集成验证。` } } },
};

export const EditInsideContainer: Story = {
  args: { scoped: true },
  parameters: { docs: { description: { story: `**用户目标**：在容器内部编辑并保留局部布局。

**前置状态**：当前范围为「区块」，「按钮」是其子项。

**操作步骤与预期（Steps）**：
1. 手动移动「按钮」或添加区块 → 坐标相对当前容器。
2. 按 Escape 返回父范围，再进入「区块」→ 子项编辑保留。

**验证边界**：本 Story 手动检查真实范围导航与内存 LayoutDraft；宿主 DOM 修改及发布需集成验证。` } } },
};
