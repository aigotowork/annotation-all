# 产品价值、架构演进与全链路闭环设计

> 文档定位：站在产品负责人与架构师视角，梳理 Annotation All 作为「Web 视觉反馈与多 Agent 协作基础设施」的核心价值、零污染架构原则、全链路流程与使用场景。

## 1. 产品核心定位与价值

Annotation All 解决的是 **Web 产品视觉/交互反馈到 AI Coding Agent 自动化修复之间的「最后一公里断层」**：

- **人类表达视觉问题很低效**：截图、口头描述、手抄 CSS 选择器与组件名成本极高，且易丢失页面状态与复现上下文。
- **Coding Agent 缺乏真实前端上下文**：看不到渲染画面、DOM/Shadow DOM/iframe 结构、React 组件树与源码位置，更不知道验证时如何避免标注层遮挡。
- **反馈流转容易碎片化**：贴进聊天窗口或 IM 的反馈没有状态机、没有逐条回复追踪、也没有「人类验收 → 补充要求 → 下一轮修复」的闭环。

Annotation All 将整个链路收敛为三个不可替代的能力支柱：

1. **高保真页面证据采集（Chrome MV3 扩展）**：不侵入业务源码，跨页采集 DOM/Shadow DOM/同源 iframe 目标、React 组件路径与源码行列、样式/布局/线框草稿、带编号截图与附件。
2. **双向 Agent 协作协议**：
   - **Agent-as-Operator（`window.annotation`）**：让浏览器 Agent 探测应用身份、暂停覆盖层拦截、检查组件树并创建高信噪比聚合反馈。
   - **Agent-as-Resolver（自包含任务包 + 能力回写链接）**：让任意 Coding Agent（OpenCode 自动派发或 Claude Code / Cursor / Codex 手动复制）在零先验上下文下接单、下载授权附件、真实浏览器验证并逐条回写平台。
3. **单一真相源控制中心（`/library/`）**：以服务端 SQLite 任务状态机为唯一真相源（`unbound → queued → dispatched → running → review → resolved`），统一管理收件箱、应用路由、外部任务包导出与人类多轮验收。

## 2. 核心架构原则：零全局环境污染与完全可迁移

早期版本要求将 4 个 Skill 软链到宿主机 `~/.config/opencode/skills/`，这会污染用户的全局 OpenCode 环境，也带来跨机迁移路径依赖。

当前架构彻底消除了全局 Skill 依赖：

| 层级 | 设计方案 | 架构收益 |
| --- | --- | --- |
| **任务指令层（`server/agent-prompt.mjs`）** | 半结构化 Prompt（`<task_context>` / `<user_followup>` / `<workflow>` / `<on_demand_guides>` / `<security_and_honesty>`），预填精确 `feedback.id` 回写模板 | 零上下文启动的 Agent 也能一步看懂完整 5 步闭环、浏览器防遮挡规则与平台回写契约 |
| **按需指南层（`server/agent-guide.mjs`）** | 服务端自托管 `/api/v1/agent/guides` 与 `/api/v1/agent/guides/{resolver,operator,visual-review,onboarding}.md`、`page-api.d.ts` | 零全局 Skill 安装；服务运行在任何机器/局域网，Agent 均可按需 HTTP 拉取最新版本 |
| **协议自描述层（`GET /api/v1/agent/tasks/:token`）** | 返回 `{ task, submission, protocol }`，显式列出 `requiredFeedbackIds`、`reportActions` 与指南链接 | 即使不装 OpenCode 插件，仅凭纯 HTTP/`curl` 也能无歧义完成全流程 |
| **原生工具加速层（`opencode-plugin/`，可选）** | 仅在需要时于项目或全局 `opencode.json` 挂载 `plugins`，提供 4 个结构化 `annotation_*` 工具 | 插件是体验加速器，而非运行前提 |

## 3. 全链路业务场景与角色闭环

### 场景 A：人类标注 → OpenCode 自动派发与多轮验收（主链路）
1. 前端应用在入口声明稳定身份 `window.appinfo`（不依赖随机开发端口或 URL）。
2. 人类在真实页面打开扩展标注、截图并点击「发送反馈」。
3. 服务端冻结不可变 `Submission` 快照，按 `appId/projectId` 路由到绑定的 OpenCode 项目、仓库子目录与主控 Agent，发送半结构化任务 Prompt。
4. Agent 拉取任务与授权附件 → 上报 `progress`（控制中心进入 `running`）→ 整体根因修复并真实构建测试 → 在浏览器中调用 `window.annotation?.toolbar?.setPaused(true)` 防遮挡验收 → 提交含摘要与全量 `feedbackId` 的报告（进入 `review`）。
5. 人类在控制中心查看逐条内联回复与摘要，点击「确认已解决」（`resolved`）或「要求继续处理」附补充要求触发第 N+1 轮。

### 场景 B：人类标注 → 复制任务包给外部平台 Agent（Claude Code / Cursor / Codex）
1. 无需配对 OpenCode，也无需先配置应用绑定（`unbound` 态同样可用）。
2. 在控制中心任意已提交反馈点击「复制 Agent 任务包」（`GET /api/v1/opencode/handoff/:submissionId`），获得内联完整 Markdown、能力回写链接与按需指南地址的半结构化 Prompt。
3. 外部 Agent 粘贴后即可下载截图附件、修复验证，并通过能力链接将进度与逐条报告回写到 Annotation All 控制中心进入 `review`，人类同样在平台统一验收。

### 场景 C：AI 审查 Agent 巡检应用 → 触发修复 Agent 自动优化（Agent-to-Agent Dogfooding）
1. 审查 Agent 按需拉取 `/api/v1/agent/guides/visual-review.md` 与 `operator.md`。
2. 通过 `window.annotation` 暂停覆盖层走查真实用户流程、截图审视 5 轴质量，恢复覆盖层后将同主题发现聚合为 3–6 条高信噪比批注并发送。
3. 控制中心自动路由给目标项目的 Coding Agent 完成整体修复与回写，人类做最终把关。
