# Capability Map: OpenCode 协作闭环

## 目标

在现有 Annotation All 服务中加入可选的 OpenCode 集成，让已提交反馈能够进入持久任务队列，由指定项目的主控 Agent 判断、处理和报告，用户从反馈版本中跟踪并验收结果。

| 模块 ID | 职责 | 依赖 |
|---|---|---|
| `opencode-connection` | 服务端持久配置、OpenCode LAN API 连接、项目和 Agent 发现 | — |
| `feedback-jobs` | 提交去重、持久任务状态、队列和 OpenCode 主控会话协调 | `opencode-connection` |
| `agent-feedback-api` | 以链接调用的任务读取、附件读取、进度、报告和逐条回复 API | `feedback-jobs` |
| `review-controls` | 收件箱状态、统计、重试、补充要求和用户验收 | `feedback-jobs`, `agent-feedback-api` |

构建顺序：`opencode-connection` → `feedback-jobs` → `agent-feedback-api` → `review-controls`。

## 全局产品决定

- 所有端点集成在现有 Annotation All HTTP 服务与配置端口，默认不启用；配置不完整时不得派发任务。服务使用现有 4400 server，不另起服务进程。
- 使用一般 HTTP/curl；默认不要求 MCP、第三个服务、认证头或本地文件路径。
- 服务 UI、OpenCode 连接和 Agent 链接均复用 Annotation All 的 4400 端口，不新增监听器或认证机制；需从其他设备访问时，用户通过现有 `HOST=0.0.0.0 npm run server` 显式开启 LAN 监听。
- OpenCode 项目路径由 OpenCode 解析。Annotation All 配置使用 OpenCode 项目 ID 和 Agent ID。
- OpenCode 主控 Agent 持有决策权，能够查看新任务并决定分发子 Agent。Annotation All 保存事实、任务状态及幂等边界，不模拟主控 Agent 的任务判断。
- 提交快照不可变；任务状态和 Agent 报告不覆盖反馈正文。服务重启后必须能恢复未完成工作。
- 只有用户确认后任务才是 `resolved`。Agent 报告、会话空闲和单条回复都不能自动关闭任务。
