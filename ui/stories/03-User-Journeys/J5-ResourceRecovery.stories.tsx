/** @aiPurpose Manual resource discovery and recovery paths using existing local SDK fixtures. */
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { CatalogHarness, EditorHarness } from "../fixtures/ResourceHarness";
import { manualPlay } from "../fixtures/manual-play";

const meta = {
  component: CatalogHarness,
  parameters: { docs: { description: { component: `**用户目标**：查找素材，并从离线或版本冲突中恢复工作。

**前置状态**：真实 Catalog 与 ResourceEditor 使用内存 SDK；默认目录含 #122 批注与 #123 React 组件，各异常状态可独立进入。

**操作步骤与预期（Steps）**：
1. 搜索无结果并清空 → 原目录恢复。
2. 离线时手动重试 → 本地查询恢复。
3. 冲突时点击「继续编辑」再保存 → 采用最新正文并保留原草稿。

**验证边界**：每次挂载新建缓存，刷新重置；重试、续写和保存要求可信原生点击，脚本仅验证可观察状态与搜索。HTTP、离线副本、并发仲裁和真实代理回复需宿主集成。` } } },
} satisfies Meta<typeof CatalogHarness>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SearchAndRecoverNoResults: Story = {
  parameters: { docs: { description: { story: `**用户目标**：从无匹配搜索恢复到可浏览目录。

**前置状态**：目录含 #122 批注与 #123 React 组件，搜索为空。

**操作步骤与预期（Steps）**：
1. 检查目录 → OrderRow 素材可见。
2. 输入 no-match → 显示「无匹配素材」。
3. 清空搜索 → 原有素材恢复。
4. 手动点击 #122 的「查看内部」再「返回目录」→ 可查看 122.1 并返回。

**验证边界**：搜索由内存 SDK 提供；钻取要求可信点击，按手动步骤检查。选择只回显本地名称，真实素材打开与服务查询需宿主集成。` } } },
  play: manualPlay(async ({ canvas, userEvent, step }) => {
    await step("1. 检查目录 → 已有素材可见", async () => {
      await expect(await canvas.findByText("OrderRow · src/orders/OrderRow.tsx:24")).toBeVisible();
    });
    await step("2. 输入无匹配搜索 → 显示无匹配反馈", async () => {
      await userEvent.type(canvas.getByRole("searchbox", { name: "搜索根素材" }), "no-match");
      await expect(await canvas.findByText("无匹配反馈", { exact: true })).toBeVisible();
    });
    await step("3. 清空搜索 → 原有素材恢复", async () => {
      await userEvent.clear(canvas.getByRole("searchbox", { name: "搜索根素材" }));
      await expect(await canvas.findByText("OrderRow · src/orders/OrderRow.tsx:24")).toBeVisible();
    });
  }),
};

export const RetryOfflineCatalog: Story = {
  args: { state: "error" },
  parameters: { docs: { description: { story: `**用户目标**：离线查询失败后恢复浏览素材。

**前置状态**：内存 SDK 的首次查询固定失败，自动重试关闭。

**操作步骤与预期（Steps）**：
1. 检查失败状态 → 显示「素材服务暂时离线」与「重试」。
2. 手动点击「重试」→ 根素材列表恢复，可继续搜索或进入 #122。

**验证边界**：脚本仅检查失败与恢复入口；重试要求可信原生点击。后续成功为本地确定性结果，真实断网及后台同步需宿主集成。` } } },
  play: manualPlay(async ({ canvas, step }) => {
    await step("1. 检查离线失败 → 错误与重试入口可见", async () => {
      await expect(await canvas.findByText("素材服务暂时离线")).toBeVisible();
      await expect(canvas.getByRole("button", { name: "重试" })).toBeEnabled();
    });
  }),
};

export const WaitForCatalog: Story = {
  args: { state: "pending" },
  parameters: { docs: { description: { story: `**用户目标**：理解素材查询尚未完成的状态。

**前置状态**：查询 Promise 持续 pending，目录显示加载反馈。

**操作步骤与预期（Steps）**：
1. 手动检查加载反馈 → 无已加载素材，不自动跳转。
2. 切换到 Search And Recover No Results → 查看独立的已加载目录。

**验证边界**：Fixture 故意保持等待，无自动完成或取消能力；真实请求超时、重试与取消需宿主集成。` } } },
};

export const EmptyLibrary: Story = {
  args: { state: "empty" },
  parameters: { docs: { description: { story: `**用户目标**：辨认尚无素材的目录。

**前置状态**：SDK 固定返回空列表，无搜索筛选。

**操作步骤与预期（Steps）**：
1. 检查目录 → 显示「暂无素材」。
2. 手动输入搜索或切换类型 → 显示无匹配状态；清除后恢复空目录。

**验证边界**：Fixture 不提供导入或发布，脚本检查初始空态；真实创建素材及服务持久化需宿主集成。` } } },
  play: manualPlay(async ({ canvas, step }) => {
    await step("1. 检查空目录 → 显示暂无反馈", async () => {
      await expect(await canvas.findByText("暂无反馈", { exact: true })).toBeVisible();
    });
  }),
};

export const ContinueAfterConcurrentEdit: Story = {
  render: () => <EditorHarness state="conflict" />,
  parameters: { docs: { description: { story: `**用户目标**：在保留原草稿的情况下继续处理版本冲突。

**前置状态**：#122 已标记版本冲突，当前正文未提交，快照含其他窗口的新正文。

**操作步骤与预期（Steps）**：
1. 手动检查冲突提示与正文 → 可辨认未保存内容。
2. 点击「继续编辑」→ 加载最新正文，原草稿保留于本地会话。
3. 修改并点击「保存」→ 本地回显保存意图。
4. 打开「更多操作」→ 低频动作与危险草稿操作分组展示。

**验证边界**：续写与保存要求可信原生点击，按手动步骤检查；Fixture 不提交服务，并发仲裁与真实持久化需宿主集成。` } } },
};

export const MissingAddress: Story = {
  render: () => <EditorHarness state="missing" />,
  parameters: { docs: { description: { story: `**用户目标**：识别缺失资源并避免编辑错误内容。

**前置状态**：编辑器收到缺失地址 122.9，没有有效素材快照。

**操作步骤与预期（Steps）**：
1. 手动检查缺失状态 → 显示目标地址，不出现可编辑的旧正文。
2. 切换到目录 Story → 可寻找有效资源。

**验证边界**：Fixture 只呈现固定缺失输入，不修复引用或自动重定向；真实地址解析与资源恢复需宿主集成。` } } },
};

export const ReviewAgentReply: Story = {
  render: () => <EditorHarness state="reply" />,
  parameters: { docs: { description: { story: `**用户目标**：结合素材上下文复核代理回复。

**前置状态**：#122 的编辑器已加载，包含固定回复「已调整间距，等待你复核。」。

**操作步骤与预期（Steps）**：
1. 手动阅读正文、回复及时间 → 可关联同一素材上下文。
2. 编辑本地正文并点击「保存」→ 仅记录本地意图。

**验证边界**：回复为固定 Fixture 样本；真实代理执行、页面变化、SSE 连接及持久化需宿主集成。` } } },
};
