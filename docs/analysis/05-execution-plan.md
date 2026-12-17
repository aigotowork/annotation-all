# Annotation All 零妥协重构执行计划

> 日期：2026-12-16  
> 状态：已拍板（废除双轨 MCP/SSE/Webhook，管理后台重构为反馈与 Agent 控制中心）。

## 分批交付计划

### Batch 1：领域模型与服务端底座重构
- 拆除 `server/collaboration.mjs`（移除 `/mcp`、`/api/v1/events`、Webhook 与 `ANNOTATION_AGENT_TOKEN`），独立为 `server/submission.mjs`（`Submission` + `SubmissionError`）。
- 重构 `server/agent-tasks.mjs`：
  - `agent_tasks.scope` 仅冻结业务路由目标（`openCodeProjectId`、`workingDirectory`、`agentId`、`application`），不再冻结易变的 OpenCode `token` / `url` / `annotationUrl`。
  - 新增显式 `unbound` 状态：未声明 `window.appinfo` 或未绑定应用时不再静默跳过，支持在后台补绑后一键派发（`action: "dispatch"`）。
  - 记录并返回 `sessionId` 与 `sessionUrl` 供后台直达 OpenCode 会话。
  - 升级派发提示词，优先指引使用 OpenCode `annotation` 插件工具。
  - 清理历史 ID 迁移代码与兼容分支。
- 重构 `server/agent-api.mjs`、`server/opencode.mjs`、`server/repository.mjs`、`server/index.mjs`：
  - `localPairLink()` 按 `PATH` 查找 `opencode`，不再硬编码 Node 同目录。
  - 自适应本机 `127.0.0.1` 与局域网 IP 回调，不再在同机场景强迫必须切换局域网 IP。
  - `opencode-config` 移除 V1 顶层残留 `projectId/agentId`，彻底分离连接与 `bindings[]`。
  - 新增 `GET /api/v1/opencode/overview` 返回 `{ config, stats, bindings, discoveredApps, serverUrl }`。
  - `Resource.header()` 携带 `appinfo`，`ResourceLibrary.search()` 在服务端附带权威 `task` 摘要，彻底替代本地队列。

### Batch 2：双向 Agent 能力（页面 API + OpenCode 插件 + 对外 Skill）
- `extension/annotator.js`：补齐 `toolbar.setPaused(boolean)`、`session.state.appinfo` 与 `extension/page-api.d.ts`。
- `opencode-plugin/`：实现标准 OpenCode V2 插件，注册 `annotation` 命名空间工具（`annotation_get_task`、`annotation_download_attachment`、`annotation_report_progress`、`annotation_submit_report`），自动落盘附件供多模态模型直接查看。
- `skills/annotation-all-operator/SKILL.md` 与 `skills/annotation-all-resolver/SKILL.md`：沉淀面向外部浏览器 Agent 与开发 Agent 的正式操作规范。

### Batch 3：管理后台重构为“反馈与 Agent 控制中心”
- 删除 `ui/library/review-queue.js` 与 `localStorage` 本地待办队列。
- 重构 `ui/library/` 为 3 个一级工作区：**反馈收件箱**、**应用与路由**（替代隐藏弹窗）、**接入与诊断**。
- 收件箱按服务端真实任务状态（待验收 / 处理中 / 需处理 / 未提交 / 已解决）与应用名筛选；详情页顶部常驻任务状态横幅（含 OpenCode 会话直达、处理摘要、确认解决/继续处理/重试/补绑派发）。
- 移除手工登记组件、独立导入、跨根移动/提升等通用 CMS 冗余入口。
- 同步更新 Storybook Stories 与 Fixture。

### Batch 4：测试、文档重写与真实闭环验证
- 删除过时测试，更新单测、浏览器集成测试与新增 OpenCode 插件测试。
- 重写 `README.md`、`server/design.md`、`docs/ARCHITECTURE.md`、`docs/QUICKSTART.md`，清理过时 `docs/MCP-AGENT-GUIDE.md`。
- 执行全量构建、单测、Storybook 检查、浏览器测试与真实 4400 服务验证。
