/** @aiPurpose Separate component inspection, comment commit and cancellation journeys. */
import React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { StructureHarness } from "../fixtures/StructureHarness";
import { manualPlay } from "../fixtures/manual-play";

const meta = {
  title: "03-User-Journeys/J2 Structure to Annotate",
  component: StructureHarness,
  args: { journey: true },
  parameters: { docs: { description: { component: `**用户目标**：检查组件结构并为目标添加或取消批注。

**前置状态**：真实结构面板显示 OrderList → OrderPortal → OrderRow 路径，批注初始为空。

**操作步骤与预期（Steps）**：
1. 聚焦组件后返回完整路径 → 子树范围随之改变。
2. 打开批注并添加 → 重开保留文字；取消 → 重开为空。

**验证边界**：Fixture 提供路径并测量示例 DOM；评论仅在内存保存。React Fiber 探测、页面标记与资源发布需宿主集成。` } } },
} satisfies Meta<typeof StructureHarness>;
export default meta;
type Story = StoryObj<typeof meta>;

export const InspectAndAnnotate: Story = {
  parameters: { docs: { description: { story: `**用户目标**：为当前结构目标提交一条可再次查看的批注。

**前置状态**：完整组件路径可见，当前批注目标为 OrderRow，评论卡关闭。

**操作步骤与预期（Steps）**：
1. 点击「批注此元素」并输入 → 评论框显示待提交文字。
2. 点击「添加」 → 评论卡关闭，文字保留在本故事内存。
3. 重开批注 → 输入框恢复已提交文字。

**验证边界**：真实编辑器执行输入与提交，Fixture 保留文本；发布资源、创建页面标记与 Fiber 检测需宿主集成。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 打开目标批注并输入 → 显示待提交文字", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "批注此元素" }));
      await userEvent.type(canvas.getByRole("textbox"), "请增加订单状态间距。");
      await expect(canvas.getByRole("textbox")).toHaveValue("请增加订单状态间距。");
    });
    await step("2. 添加批注 → 评论卡关闭并提交到本地内存", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "添加" }));
      await waitFor(() => expect(canvas.queryByRole("textbox")).not.toBeInTheDocument());
    });
    await step("3. 重开批注 → 已提交文字保留", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "批注此元素" }));
      await expect(canvas.getByRole("textbox")).toHaveValue("请增加订单状态间距。");
    });
  }),
};

export const FocusAndReturn: Story = {
  args: { focused: true },
  parameters: { docs: { description: { story: `**用户目标**：从局部组件恢复完整结构上下文。

**前置状态**：结构面板聚焦 OrderPortal，页面轮廓来自示例 DOM。

**操作步骤与预期（Steps）**：
1. 点击「完整路径」 → OrderList 同时出现在路径与子树入口。
2. 手动重新聚焦组件或调整深度 → 面板与目标轮廓随选择改变。

**验证边界**：Fixture 管理聚焦与深度；真实宿主结构发现和源码跳转需集成验证。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 返回完整路径 → OrderList 回到路径与子树", async () => {
      await userEvent.click(canvas.getAllByRole("button", { name: "完整路径" }).at(-1)!);
      await expect(canvas.getAllByRole("button", { name: "聚焦 OrderList" })).toHaveLength(2);
    });
  }),
};

export const CancelNewComment: Story = {
  args: { noteOpen: true },
  parameters: { docs: { description: { story: `**用户目标**：取消临时批注并保持当前结构目标。

**前置状态**：OrderRow 的新建评论卡已打开，尚无已提交文本。

**操作步骤与预期（Steps）**：
1. 输入临时评论 → 输入框显示文字。
2. 点击「取消」 → 评论卡退出。
3. 再次打开批注 → 输入为空，临时内容未提交。

**验证边界**：真实评论卡处理取消，Fixture 保持结构目标；宿主草稿与跨页同步需集成验证。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 输入临时评论 → 显示未提交文字", async () => {
      await userEvent.type(canvas.getByRole("textbox"), "暂不提交");
      await expect(canvas.getByRole("textbox")).toHaveValue("暂不提交");
    });
    await step("2. 取消批注 → 评论卡退出", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "取消" }));
      await waitFor(() => expect(canvas.queryByRole("textbox")).not.toBeInTheDocument());
    });
    await step("3. 重开批注 → 临时文字已清除", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "批注此元素" }));
      await expect(canvas.getByRole("textbox")).toHaveValue("");
    });
  }),
};
