# 双向 Agent 体系与 OpenCode 深度集成方案

> 日期：2026-12-16  
> 定位：项目基石文档 03 —— 重新设计 Annotation All 与 Agent 双向协作的完整契约、Skill 体系与 OpenCode 插件接入方案。

---

## 1. 总体架构收敛：废除双轨，统一为单一领域契约

不再并行维护“旧版 MCP/SSE/Webhook”与“新版 OpenCode 能力链接”两套割裂模型。整套服务端协作能力收敛为一个清晰的**反馈任务领域（Feedback Dispatch Domain）**：

```text
[真实网页 / 扩展] ──(同步)──▶ [Annotation All 本地服务 :4400]
                                    │
         ┌──────────────────────────┼──────────────────────────┐
         ▼                          ▼                          ▼
  [1. 控制中心 Web UI]     [2. OpenCode 接入层]       [3. 标准 Agent Skill]
   管理应用绑定、任务看板     通过插件/工具 + 会话派发    教任意 Agent 操作页面
   查看回复与人工验收         读取证据、回写进度与报告    与消费反馈任务
```

核心设计原则：
1. **一个权威状态机**：服务端 `FeedbackTask` 是任务状态的唯一真相源（`unbound` / `queued` / `dispatched` / `running` / `blocked` / `review` / `failed` / `resolved`）。
2. **关注点严格分离**：
   - `OpenCodeConnection` 聚合：持有 `url`、`token`、健康状态、可用项目与 Agent 列表；
   - `AppBinding` 聚合：持有 `(appId, projectId?) -> (openCodeProjectId, workingDirectory, agentId, enabled)` 映射；
   - `FeedbackSubmission` 聚合：不可变提交快照（`markdown`、`feedback[]`、`resources[]`、`attachments[]`、`appinfo`）；
   - `FeedbackTask` 聚合：关联一次提交的路由目标（**只存路由目标，不存连接 `token`**）、轮次、能力令牌、会话引用、进度、摘要与验收记录。
3. **显式状态，拒绝静默跳过**：页面未声明 `window.appinfo` 或未匹配到 `AppBinding` 时，任务显式记录为 `unbound`（附原因），允许用户在后台补绑后一键派发。

---

## 2. 方向 A：工具提供给 Agent 使用（Agent-as-Operator）

要让 Agent 真正顺手地使用 Annotation All，需要从**能力补齐**和**文档/Skill 封装**两方面落地。

### 2.1 `window.annotation` 契约补齐与整理
保留优雅的 `DocumentObject` 跨隔离世界对象代理机制，补齐实战中缺失的关键能力：

1. **覆盖层控制明确化（解决遮挡验证问题）**
   - 明确 `toolbar.setPaused(boolean)`（幂等，替代只能翻转的 `togglePause()`），让 Agent 在需要亲自点击页面按钮做验证前，可以确定性地暂停标注层，验证完再恢复。
2. **应用身份可读**
   - 在 `session.state` 中暴露当前文档解析后的 `appinfo`（以及校验错误，如果有），让 Agent 立刻确认当前页面的应用身份是否正确声明。
3. **受控的采集与提交流程（供 Agent 自检/提单）**
   - 评估通过扩展授权开关（例如“允许页面 API 触发截图与草稿提交”，默认关闭或仅对已登记的本地开发站点开启）开放：
     - `images.captureVisible()` / `images.captureElement(selector)`；
     - `feedback.save()` / `feedback.submit(options)`。
   - 这样浏览器 Agent 在自主 QA 时，可以完整走通“发现 UI 问题 → 标注并截图 → 提交反馈给开发 Agent”的自动化链路。
4. **统一自省与错误语义**
   - 为 `window.annotation` 提供 `describe()` 或稳定 TypeScript `.d.ts` 声明，让 Agent 在浏览器 JS 环境中无需猜测方法签名与返回值结构。

### 2.2 编写并发布专用 Agent Skill（`skills/annotation-all/`）
将项目内面向外部 Agent 的使用说明沉淀为标准 Skill（与项目自身开发用的 Storybook skills 明确区隔）：
- **`annotation-all-operator` Skill**：教浏览器 Agent 如何在页面上使用 `window.annotation`：
  - 探测扩展是否激活、如何暂停/恢复标注层避免遮挡真实交互；
  - 如何用 `structure` 读取 React 组件路径与源码位置；
  - 如何用 `feedback.add()` / `layout.canvas` / `images` 创建结构化视觉反馈；
  - 常见陷阱（Shadow DOM `>>>`、同源 iframe `::frame`、句柄失效重取规则）。
- **`annotation-all-resolver` Skill**：教 OpenCode / Coding Agent 如何高质量承接并处理 Annotation All 反馈：
  - 如何拉取任务详情、下载并查看授权截图/附件、读取 DOM 与 React 诊断；
  - 如何在修复后做真实浏览器验证（包括先暂停标注层再实操）；
  - 如何按 `feedbackId` 逐条汇报，严格区分“代码构建通过”与“真实交互已验证”，绝不虚报验收。

---

## 3. 方向 B：通过插件方式接入 OpenCode（Agent-as-Resolver）

目前服务端通过往 OpenCode 主控会话发送一段硬编码的 `curl` 提示词来驱动 Agent。为了真正做到稳定、可演进、易维护，应升级为 **“OpenCode 插件/工具 + 轻量事件触发”** 模式：

### 3.1 从“裸 curl 提示词”升级为“OpenCode Plugin / Toolset”
在 OpenCode 侧提供一个轻量的 Annotation All 插件（或本地 Tool / MCP 工具集，由 OpenCode 加载），向主控 Agent 暴露结构化工具：

| 工具名 | 参数 | 职责 |
| --- | --- | --- |
| `annotation_get_task` | `{ taskUrl }` 或 `{ submissionId }` | 拉取完整反馈 Markdown、每条 `feedbackId`、目标应用、用户补充要求及附件清单 |
| `annotation_download_attachment` | `{ taskUrl, hash, destPath? }` | 将授权截图/文件安全下载到本地临时目录，直接返回文件路径供多模态模型查看（不再让 Agent 自己处理 base64） |
| `annotation_report_progress` | `{ taskUrl, round, status, progress }` | 上报 `running` 阶段进度，或上报 `blocked` / `failed` 原因（内置幂等 `requestId`） |
| `annotation_submit_report` | `{ taskUrl, round, summary, replies }` | 提交最终完整报告与逐条 `feedbackId` 回复，自动校验覆盖完整性并进入 `review` |

**优势**：
- 服务端派发给 OpenCode 的消息从“一大段 fragile 的 curl 拼装指南”简化为一条极简的结构化任务通知（任务链接 + 目标应用 + 轮次 + 补充要求）；
- 附件由插件直接落盘为图片文件，OpenCode Agent 可直接 `read` 图片进行视觉理解，不再需要手动写脚本解码 base64；
- 幂等键、轮次校验、错误重试封装在插件代码中，彻底消除不同模型写错 `curl` 参数的问题。

### 3.2 服务端连接与派发机制重构
1. **修复连接与发现层**：
   - 彻底移除 `config` 顶层遗留的 V1 `projectId` / `agentId`，连接配置只保留 `url`、`token`、`enabled`、`annotationUrl`；
   - `localPairLink()` 不再假设 `opencode` 在 `dirname(process.execPath)`，而是按 `PATH` 查找 `opencode`（必要时支持环境变量覆盖）；
   - 支持**本机直连模式（`127.0.0.1:4400`）与局域网模式（`192.168.x.x:4400`）自适应**：当 OpenCode 与 Annotation All 在同一台机器时，不再强迫用户必须切到局域网 IP 才能开启自动处理；当跨设备时再校验局域网地址可达性。
2. **任务与连接解耦**：
   - `agent_tasks` 只冻结路由目标（`appinfo`、`openCodeProjectId`、`workingDirectory`、`agentId`），派发时动态从当前 `OpenCodeConnection` 读取 `url` 与 `token`。
   - 记录 OpenCode 返回的 `sessionID` 与可点击的会话 URL（例如 `${openCodeUrl}/session/${sessionID}`），让后台可以直接一键跳进 OpenCode 观察 Agent 实时执行过程。
3. **可控的派发策略与超时恢复**：
   - 为 `dispatched` / `running` 增加心跳或超时提示（例如超过 N 分钟无进度更新在后台高亮提示，允许用户一键“重新通知”或“重置重试”）。
   - 保留单项目复用主控会话的设计，但允许未来按应用配置会话策略（复用主控会话 vs 每次提交独立会话）。

### 3.3 统一对外协议（决定旧 MCP 的去留）
- 如果 OpenCode 侧直接采用 OpenCode 插件调用 `/api/v1/agent/tasks/*` HTTP API，那么旧版 `server/collaboration.mjs` 中的 `ANNOTATION_AGENT_TOKEN` + `/mcp` + `/api/v1/events` 可以**彻底下线或降级为可选的只读事件流**，不再与核心反馈任务模型耦合，避免一套系统维护两套心智与文档。
