# Spec: Feedback Agent Tasks — V1

## Objective

当 OpenCode 集成已启用时，每份新提交的反馈在同一个 SQLite 事务中创建一个可恢复任务。Annotation All 将任务交给配置项目中的 OpenCode 主控 Agent；主控决定是否以及如何创建子 Agent 会话。提交重试不会创建重复任务。

## Tech Stack

Node.js 24、SQLite、OpenCode V2 HTTP API、现有 `submission` 冻结快照和提交幂等回执。

## Commands

- Build: `npm run build`
- Tests: `npm test`
- Browser verification: `npm run test:browser`

## Project Structure

- `server/agent-tasks.mjs`: SQLite 队列、状态转换、幂等派发协调
- `server/opencode.mjs`: 创建/恢复主控会话、发送任务通知、查询会话
- `server/repository.mjs`: 在提交事务写入任务、查询统计
- `tests/opencode.test.mjs`: 模拟 OpenCode API 与恢复行为

## Code Style

任务是提交快照的关联记录，不修改快照。Annotation All ID 与任务 URL 统一使用 12 位字母数字。OpenCode API 要求 `ses_`/`msg_` 类型前缀，因此其后使用同样的 12 位随机值。同轮重试复用 OpenCode ID，新轮次换新 ID。

## Testing Strategy

Node 单元 + HTTP repository 测试覆盖未配置、关闭、开启派发；重复提交只建一任务；服务重启后恢复；每个新提交入口进入已存主控会话；错误会话 ID 不能触达其他任务；会话创建和消息重放不重复；prompt 带总数与任务链接。Mock 断言各入口读取同一配置，开关变化即时生效。

## Boundaries

- Always: 为配置项目创建并持久复用一个主控会话；新反馈消息和可恢复任务数放入这个会话的 prompt，主控决定是否创建专门子 Agent；只关注由本服务保存的消息/会话状态。
- Ask First: 多项目调度、取消 OpenCode 会话或改变用户已有 Agent 策略。
- Never: 假设 OpenCode 子 Agent 会话 ID 可预先创建；依赖仅 live 的事件流作为恢复依据；OpenCode 不可用时丢掉任务；把通知塞进用户手动创建的会话。

## Success Criteria

- 新提交与 Agent job 在 SQLite 同一事务产生。
- API 失败时任务保留且可继续；未知请求结果用原 ID 查询或重放。
- 服务重启从 SQLite 继续处理；不重复通知同一任务轮次。
- 主控以其自身规则选择专门 Agent；服务不承担模型规划职责。
- 提示词简洁包含任务链接、反馈和补充要求、实施验证、逐条报告与人工验收；不附加无关队列统计。

## Out of Scope (Deferred)

- 多项目并行处理、worktree 隔离、附件上传到 OpenCode 媒体存储。
- 每条反馈单独建 OpenCode 顶级 session；首版所有提交共用其项目主控会话接收任务链接，由主控决定后续分工。

## Open Questions

- 无；首版为每个已配置项目新建一条主控 Agent session 并持久复用；服务任务表提供权威统计，主控 Agent 决定派生会话。
