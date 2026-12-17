# Annotation All Server · 服务契约

## 1. 对象与边界

服务端分配的根编号小于 $2^{52}$。扩展尚未预留号段时，在 $2^{52}$ 到 $2^{53}-1$ 之间使用由副本 ID 映射的 65536 个连续离线编号，计数器与草稿在同一 IndexedDB 事务持久化。同步时校验副本区间、已发行记录与版本戳；发生冲突时保留双方，不覆盖已有记录。

`ResourceAddress { rootId, localPath }` 是值对象。一个已发布根及其 `owns` 子树构成聚合，根与子地址分别从 `100` 和 `1` 起分配。`Resource` 校验类型与关系，`ResourceTree` 修改树，`ResourceGraph` 解析引用、反向批注与导出，`ResourceLibrary` 协调应用操作与事务。

根保存 `{ rootId, header, stamp, updatedAt }` 与完整 `Resource { kind, data, lastChild, relations }` 快照。`Resource.header()` 携带页面的 `appinfo`，`ResourceLibrary.search()` 在服务端返回权威 `task` 摘要，彻底替代浏览器本地待办队列。

服务默认监听 `127.0.0.1:4400`；设置 `HOST=0.0.0.0` 可在可信局域网内通过私有 IPv4 访问控制中心与任务接口（无独立用户认证）。SQLite 保存共享状态；扩展 IndexedDB 保存离线副本与待同步队列。

## 2. 对象 SDK 与 HTTP Transport

控制中心与扩展通过 `connectLibrary(transport)` 调用对象方法，契约统一声明在 [`extension/application/library-contract.js`](../extension/application/library-contract.js)。

- `GET /library/`：提供控制中心单页应用 HTML 与构建产物（`GET /` 与 `GET /library` 308 重定向至此）。
- `POST /api/v1/library`：接收 JSON `{ "operation": "...", "args": [...] }`，`Content-Type: application/json`，响应 `{ "value": ... }` 或 `{ "error": { "code": "...", "message": "..." } }`。不开放跨源访问（仅允许同源及本机 `127.0.0.1` 下的 `chrome-extension://`）。
- `GET /api/v1/library/resources/<address>`：读取资源视图；带附件扩展名（如 `/api/v1/library/resources/100.1.png`）直接返回二进制附件。

| 操作 | 参数 | 返回 `value` |
| --- | --- | --- |
| `search` | `[{ text?, kind? }]` 或 `[]` | 已发布根摘要列表（含 `stamp`、`updatedAt`、`appinfo` 及服务端权威 `task` 摘要），按更新时间排序 |
| `browse`, `open` | `[address]` | `state: "available"` 时的资源视图、根 `stamp`、目标与反向批注（含子批注 `body` 与 `replies`）；缺失返回 `state: "missing"` |
| `publish` | `[resource, draftKey?]` | 新地址、摘要与 `stamp` |
| `save` | `[address, resourceView, stamp]` | 原地址、摘要与新 `stamp` |
| `addComment` | `[owner, resource, stamp, draftKey?]` | 新评论地址、摘要与 `stamp` |
| `move`, `promote`, `remove` | 对应地址与观察 `stamp` | 更新后摘要与 `stamp`，或删除成功返回 `null` |
| `export`, `latestPage` | `[address]`、`[]` | `{ entry, resources, missing }`；无最近页面返回 `null` |
| `format` | `[address]` | 带当前服务绝对地址的资源与附件链接 Markdown |
| `previewSubmission` | `[address, stamp, { images, react }]` | 只读投影 `{ markdown, attachments: [{ name, size }], feedback: [{ id, address }] }` |
| `submit` | `[address, stamp, { images, react }]` | 冻结不可变快照并创建/关联任务，返回交付回执 `{ id, stamp, createdAt, replies, task }` |
| `delivery` | `[address, stamp]` | 当前版本交付回执（含最新回复与权威任务状态）；未提交返回 `null` |
| `agentTaskDecision` | `[address, stamp, { round, action, note? }]` | 人工验收/流转任务：`resolve`、`continue`、`retry` 或 `dispatch`（针对 `unbound` 任务补绑后派发） |
| `replicaIdentity` | `["numeric"]` | 持久化库标识 |
| `reserveRootNumbers` | `[replicaId]` | 预留连续根号段 `{ first, last }` |
| `replicaState` | `[]` | `{ roots: [{ row, resource }], latestPage }` 事务快照 |
| `applyReplicaChange` | `[{ replicaId, roots, latestPage? }]` | 原子应用离线副本变更（含提交快照与任务创建），成功返回 `null` |
| `loadDraft`, `saveDraft` | `[key]`、`[key, value]` | 工作区共享草稿读写 |

### 幂等性与错误码

- 写操作必须携带 `Idempotency-Key`（1–128 位字母、数字、`_` 或 `-`）。回执与修改在同一 SQLite 事务提交；相同键重放相同请求字节返回原回执，请求体不同返回 `409 IDEMPOTENCY_KEY_REUSED`。传输中断后未确认结果时 SDK 抛出 `WRITE_OUTCOME_UNKNOWN`，必须以原键重放。
- 请求体上限 32 MiB。
- 错误码：`400 BAD_REQUEST` / `BAD_CONFIGURATION`、`403 FORBIDDEN`、`404 NOT_FOUND` / `RESOURCE_NOT_FOUND`、`409 VERSION_CONFLICT` / `IDEMPOTENCY_KEY_REUSED`、`413 PAYLOAD_TOO_LARGE`、`422 INVALID_RESOURCE`、`503 BUILD_REQUIRED`、`500 INTERNAL_ERROR`。

## 3. 持久化与证据边界

使用 Node.js 24+ 内置 `node:sqlite`：

- `roots`：聚合快照与摘要；`binaries`：图片与文件 BLOB（与所属记录同事务写入/替换/删除）；
- `settings`：库标识、目录计数、最近页面、草稿及 `opencode-config`；
- `receipts`：写操作幂等回执；
- `submissions` / `submission_attachments` / `agent_tasks` / `agent_task_receipts`：不可变提交快照、SHA-256 内容寻址授权附件、任务状态机与 Agent 回写幂等记录。

`dom-element` 的 `data.details` 保存样式与属性快照，`data.diagnostic` 保存 React props/state/hooks；两者属于目标自身，不分配子资源地址。提交时 `react` 开关仅控制是否包含 `diagnostic`，`images` 开关控制所有图片与文件附件；未授权附件不进入冻结快照，图片仅交付成品不含原图。

## 4. 反馈任务领域与 OpenCode V2 协议

旧版 `/mcp`、`/api/v1/events`（SSE）、Webhook 与 `ANNOTATION_AGENT_TOKEN` 已完全移除。服务端协作统一收敛为由 `server/submission.mjs`、`server/agent-tasks.mjs`、`server/agent-api.mjs` 与 `server/opencode.mjs` 驱动的 **Feedback Dispatch Domain**。

### 4.1 领域聚合分离

1. **`OpenCodeConnection`（`opencode-config`）**：仅保存连接配置 `{ enabled, annotationUrl, engines, bindings }`，采用单一 `engines[]` 模型（无顶层 `url`/`token` 双轨字段）。凭据 `token` 仅留在服务端 SQLite。
2. **`AppBinding`（`bindings[]`）**：映射 `(appId, projectId?) -> (openCodeProjectId, workingDirectory, agentId)`。`workingDirectory` 必须位于所选 OpenCode 项目的规范仓库目录内。
3. **`Submission`（`server/submission.mjs`）**：不可变提交快照，冻结 `markdown`、`feedback[]`、`resources[]`、`attachments[]` 与发起提交页面的 `appinfo`。
4. **`FeedbackTask`（`agent_tasks`）**：仅冻结业务路由目标（`openCodeProjectId`、`workingDirectory`、`agentId`、`application`），**不冻结**连接 `url` / `token` / `annotationUrl`（派发时动态读取当前 `OpenCodeConnection`）。任务记录 OpenCode 返回的 `sessionId` 与可点击的 `sessionUrl`。

### 4.2 显式任务状态机

任务状态为全局唯一真相源：

`unbound` → `queued` → `dispatched` → `running` → `review` → `resolved`

（执行过程中可转入 `blocked` 或 `failed`，验收或重试时轮次 `round` 递增并签发新的 12 位能力令牌，旧令牌立即失效。）

- 页面未声明 `window.appinfo` 或未命中 `bindings[]` 时，提交依然落库，但任务显式记为 `unbound`（附原因）；用户在控制中心补全绑定后调用 `agentTaskDecision({ action: "dispatch" })` 即可进入 `queued` 并自动派发。
- `opencode pair` 通过 `PATH`（或 `OPENCODE_BIN` 环境变量）查找本机 `opencode` 可执行文件。当 OpenCode 与 Annotation All 位于同一主机时，回调地址自适应支持 `127.0.0.1:<port>`；跨设备时要求以 `HOST=0.0.0.0` 启动并使用局域网 IP 回调。

### 4.3 OpenCode 管理接口

| 路由 | 方法 | 职责 |
| --- | --- | --- |
| `/api/v1/opencode/overview` | `GET` | 返回 `{ config, stats, bindings, discoveredApps, serverUrl }` 供控制中心一次性渲染 |
| `/api/v1/opencode/config` | `GET` / `PUT` | 读取或保存连接与自动派发开关（`token` 不回传客户端，仅返回 `paired: true`） |
| `/api/v1/opencode/bindings` | `GET` / `PUT` | 读取或校验并保存 `window.appinfo` 到 OpenCode 项目/目录/Agent 的路由绑定 |
| `/api/v1/opencode/stats` | `GET` | 返回各状态任务计数 |
| `/api/v1/opencode/pair` | `POST` | 本机执行 `opencode pair`（`{ local: true }`）或消费局域网配对链接（`{ link }`），返回临时 `pairId` 与发现的项目/Agent |
| `/api/v1/opencode/test` | `POST` | 校验连接连通性并返回版本与项目列表 |
| `/api/v1/opencode/agents` | `POST` | 查询指定 OpenCode 项目可用的主控 Agent 列表 |
| `/api/v1/opencode/engines` | `POST` | 注册或更新已配对的局域网/本机 OpenCode 引擎（支持多引擎并存，不同项目可绑定各自默认引擎） |
| `/api/v1/opencode/engines/<id>` | `DELETE` | 移除指定 OpenCode 引擎及其关联绑定 |
| `/api/v1/agent/review-prompt` | `GET` | 按 `url` / `context` / `focus` 参数生成自包含页面视觉审查 Prompt，引导任意 Agent 拉取自托管指南、脚本化标注截图并一键提交 |
| `/api/v1/opencode/handoff/<submissionId>` | `GET` | 生成自包含、半结构化的外部 Agent 任务包（内联反馈 Markdown、能力回写链接、按需指南地址与 `feedbackId` 模板），供 Claude Code / Cursor / Codex 等外部平台直接协作并回写状态 |
| `/api/v1/agent/guides` | `GET` | 列出服务自托管的全部 Agent 指南索引（`resolver`、`operator`、`visual-review`、`onboarding`、`page-api`），实现零全局 Skill 污染与跨机迁移 |
| `/api/v1/agent/guides/<id-or-filename>` | `GET` | 读取单篇指南（不带后缀返回 JSON；带 `.md` / `.d.ts` 后缀直接返回纯文本 Markdown 或 TypeScript 定义） |

### 4.4 Agent 能力链接接口（插件与 HTTP 通用）

每次派发轮次签发唯一的 12 位字母数字能力令牌，路径为 `/api/v1/agent/tasks/<12-char-token>`。`opencode-plugin/` 封装了对应结构化工具，未加载插件时可直接以 HTTP/`curl` 调用：

- `GET /api/v1/agent/tasks/<token>`：返回 `{ task, submission, protocol }`，包含当前轮次 `round`、目标应用、用户补充要求 `note`、反馈 `markdown`、`feedback: [{ id, address }]`、授权附件清单 `attachments: [{ hash, name, mimeType, size }]`、历史 `replies` 及自描述 `protocol`（`requiredFeedbackIds`、`reportActions`、`guidesUrl` 等）。
- `GET /api/v1/agent/tasks/<token>/attachments/<64-hex-hash>`：按授权哈希读取附件内容。
- `POST /api/v1/agent/tasks/<token>`：按本轮 `round` 与幂等键 `requestId` 回写状态或报告（同键同体返回原结果，同键异体返回 `409`）：
  - 进度/阻塞/失败：`{ "round": 1, "requestId": "...", "action": "progress" | "blocked" | "failed", "progress": "..." }`
  - 最终报告：`{ "round": 1, "requestId": "...", "action": "report", "summary": "...", "replies": [{ "feedbackId": "...", "body": "..." }] }`

- `POST /api/v1/agent/tasks/<token>/artifacts`：上传修复后验证截图（`image/png` / `image/jpeg` / `image/webp`，单张 ≤ 5 MiB，单轮 ≤ 12 张，按 `requestId` 幂等、SHA-256 复用 `submission_blobs`），供控制中心与 Before 证据并排验收；只读读取地址为 `GET /api/v1/library/artifacts/<hash>`。
- `GET /api/v1/agent/guides/target-contract.md`：统一目标与证据契约（`TargetAdapter` / `TargetDescriptor`，为未来 Canvas 等渲染载体预留同一协议）。
- 人工决策 `agentTaskDecision` 支持 `resolve`、`continue`、`retry`、`dispatch`、`reset_session`（重置 OpenCode 主控会话并重新派发），以及逐条反馈验收 `resolve_item` / `reopen_item`（传入 `feedbackId`）。
