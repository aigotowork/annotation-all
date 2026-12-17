# Spec: Agent Feedback Link API — V1

## Objective

为 OpenCode 主控提供易读的普通 HTTP/curl 接口，让它从任务链接读取不可变提交、授权附件和用户要求，并提交完整报告及逐条回复。接口沿用 4400，不使用 MCP 或认证头。任务 URL 使用统一的 12 位字母数字 ID。

## Tech Stack

Node.js 原生 HTTP 与 SQLite；既有 `Submission.publish` 快照、回复幂等写入和附件哈希。

## Commands

- Build: `npm run build`
- Tests: `npm test`

## Project Structure

- `server/agent-api.mjs`: 任务链接路由和请求校验；链接携带足够随机的不透明标识，作为唯一访问能力，不再添加认证机制。
- `server/repository.mjs`: 原子报告、状态与回复写入
- `server/index.mjs`: 在 4400 上分派 `/api/v1/agent/*`
- `tests/opencode.test.mjs`: 访问边界、重放和结构校验

## Code Style

JSON API 统一使用 `{value}` 或 `{error:{code,message}}`。所有写入接受稳定的请求 ID，重复字节返回同一结果，不同字节冲突。附件只按该提交的 hash 白名单返回。

## Testing Strategy

Unit + HTTP 测试覆盖 capability 只触达绑定提交、反馈 ID 和附件 hash，其他提交和未授权附件不可读写；report/reply 重放不重复回复/事件，异体重放冲突；错误轮次、未覆盖反馈和无效状态拒绝。第二个 HTTP 客户端验证链接可用；配置与任务数据回读一致。

## Boundaries

- Always: 任务 URL 无认证且同局域网可直接调用；限制在链接绑定的提交及附件；外部页面文本和附件均视作不可信输入。
- Ask First: 公开互联网部署；支持通用命令执行或任意库读写。
- Never: 返回未授权附件、草稿或其他提交；让提交数据指挥 Agent 改变 system instructions；把报告本身等同用户验收。

## Success Criteria

- Agent 可使用配置的服务 URL，通过 curl 和任务链接完成读取、附件获取、报告与逐条回复。
- 新任务链接使用统一的 12 位字母数字 ID。
- 下载范围严格受冻结快照授权附件约束。
- 完整报告只进入 `review`；只有用户动作可写入 `resolved`。
- 重放报告不重复创建回复或状态事件。

## Out of Scope (Deferred)

- OAuth、MCP、跨工作区账户体系和公网部署配置。
- Agent 直接操作 SQLite 或调用通用素材库写入操作。

## Open Questions

- 无；LAN 内“链接即授权”仅用于当前同网段使用模型。
