# 架构设计

Annotation All 是面向 Web 视觉反馈与 AI Coding Agent 自动化修复闭环的本地基础设施，由 **Chrome MV3 扩展**、**本机 Node.js + SQLite 控制中心服务**、**OpenCode V2 插件**与**标准 Agent Skill** 组成。

## 系统全景

```mermaid
flowchart LR
  P[真实网页 / React / 同源 iframe<br/>window.appinfo] --> O[MV3 注入覆盖层<br/>Shadow DOM]
  API[window.annotation<br/>Agent-as-Operator + Skill] <--> O
  O --> B[扩展后台<br/>截屏 / 来源校验]
  B <--> I[(IndexedDB<br/>跨页草稿 / 离线副本 / 同步队列)]
  I <-->|HTTP / 幂等键 / 版本戳| S[Node.js 24+ 服务 :4400]
  S <--> Q[(SQLite<br/>资源 / BLOB / 不可变快照 / 任务状态机)]
  C[控制中心 /library/<br/>反馈收件箱 · 应用与路由 · 接入与诊断] <--> S
  S -->|任务派发 / 会话引用| OC[OpenCode V2 主控 Agent]
  OC -->|opencode-plugin / HTTP 能力链接| S
```

## 核心领域边界

1. **采集与隔离（`extension/`）**
   - 扩展在指定标签页注入 Shadow DOM 覆盖层，不改动页面源码；截图与存储由 `background.js` 特权执行。
   - 支持开放 Shadow DOM（` >>> `）与同源 iframe（` ::frame `）；React 组件路径、源码行列及诊断字段保存在目标资源自身（`component` / `diagnostic` / `details`），不额外拆分无关子资源。
   - 样式预览、布局编辑与线框模式共享受控草稿，取消或退出自动撤销预览。
2. **资源聚合与离线同步（`extension/domain/`、`extension/infrastructure/`）**
   - `ResourceAddress { rootId, localPath }` 作为聚合内稳定地址，一个根与其 `owns` 子树构成聚合。
   - 扩展首次连接服务预领连续根号段，离线时使用副本专属离线号段；本地发布与同步队列在同一 IndexedDB 事务提交，同步携带稳定 `Idempotency-Key` 与基准版本戳，回复丢失可安全重放，并发冲突保留双方。
3. **统一反馈任务领域（`server/`）**
   - 旧版 `/mcp`、`/api/v1/events`（SSE）、Webhook 与 `ANNOTATION_AGENT_TOKEN` 已彻底移除。
   - `server/submission.mjs` 负责将某版本的反馈、授权附件（SHA-256 内容寻址）与提交页 `window.appinfo` 冻结为不可变快照。
   - `server/agent-tasks.mjs` 维护唯一权威任务状态机：`unbound` / `queued` / `dispatched` / `running` / `blocked` / `review` / `failed` / `resolved`。
   - `agent_tasks` 只冻结业务路由目标（`openCodeProjectId`、`workingDirectory`、`agentId`、`application`），派发时动态读取 `OpenCodeConnection` 的 `url` 与 `token`，避免凭据轮换导致队列失效。
   - 页面未声明 `window.appinfo` 或未配置绑定时，任务显式落库为 `unbound`，可在控制中心补绑后一键派发。

## 双向 Agent 协作架构

### 方向 A：Agent-as-Operator（`window.annotation`）

`extension/page-api.js` 与 `extension/infrastructure/document-objects.js` 将扩展内部对象类的公开原型映射为冻结的跨世界句柄，暴露在 `window.annotation`：

- **类型契约**：[`extension/page-api.d.ts`](../extension/page-api.d.ts) 定义了完整的对象句柄与状态快照类型。
- **防遮挡控制**：`toolbar.setPaused(boolean)` 幂等暂停/恢复标注层拦截，确保浏览器 Agent 在验证真实页面交互时点击不被拦截。
- **应用身份自省**：`session.state.appinfo` 暴露当前文档校验后的 `window.appinfo`。
- **操作规范**：[`skills/annotation-all-operator/SKILL.md`](../skills/annotation-all-operator/SKILL.md) 指导外部浏览器 Agent 探测会话、检查 React 组件树、创建批注与格式化 Markdown。

### 方向 B：Agent-as-Resolver（OpenCode V2 插件 + 能力链接）

1. **稳定路由**：业务页面声明 `window.appinfo = { schemaVersion: 1, appId, displayName, projectId? }`，脱离随机开发端口。
2. **低摩擦配对与派发**：服务端通过 `PATH` 查找 `opencode pair` 完成配对；同机部署支持 `127.0.0.1:4400` 直连，跨机部署支持 `HOST=0.0.0.0` + 局域网回调。派发后保存 OpenCode `sessionId` 与 `sessionUrl` 供控制中心一键跳转。
3. **插件化工具执行**：[`opencode-plugin/`](../opencode-plugin/) 向 OpenCode 注册 `annotation` 命名空间工具：
   - `annotation_get_task`：读取任务与不可变提交快照；
   - `annotation_download_attachment`：将授权截图/文件下载到本地文件，供多模态模型直接查看；
   - `annotation_report_progress`：上报 `progress` / `blocked` / `failed`；
   - `annotation_submit_report`：提交修复摘要与覆盖全部 `feedbackId` 的逐条回复，推动任务进入 `review`。
4. **零污染自托管规范与跨平台兜底**：派发 Prompt 由 `server/agent-prompt.mjs` 生成半结构化任务指令（`<task_context>` / `<workflow>` / `<on_demand_guides>` / `<security_and_honesty>`），不依赖在宿主机安装全局 Skill；所有指南与 `page-api.d.ts` 由 `server/agent-guide.mjs` 通过 `/api/v1/agent/guides` 自托管。控制中心亦提供「复制 Agent 任务包」（`/api/v1/opencode/handoff/:submissionId`），让 Claude Code / Cursor / Codex 等外部 Agent 直接消费并回写进度与逐条报告到平台。

## 控制中心（`/library/`）

`ui/library/` 与 `ui/design-system/` 构建出面向反馈闭环的 3 工作区控制中心：

- **反馈收件箱**：直接消费服务端 `search()` 返回的权威 `task` 状态与 `appinfo`（已移除浏览器 `localStorage` 本地待办队列），支持按状态/应用筛选、查看逐条回复、直达 OpenCode 会话以及执行验收决策（`resolve` / `continue` / `retry` / `dispatch`）。
- **应用与路由**：管理 `AppBinding` 与自动发现的应用列表。
- **接入与诊断**：管理 OpenCode 连接配对、自动派发开关、回调地址与系统统计。

详细接口与存储契约见 [`server/design.md`](../server/design.md)，数据模型见 [`design.md`](../design.md)。
