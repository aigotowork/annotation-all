# Spec: OpenCode 连接配置 — V1

## Objective

让 Annotation All 用 `opencode pair` 的一次性链接连接 OpenCode V2。配对后自动匹配当前工作区项目和 Build 主控 Agent；只有项目不明确时用户才选择。自动处理默认关闭。

## Tech Stack

Node.js 24、现有 HTTP server、SQLite settings 表、现有 React/Shadow DOM 素材库。无新增运行时依赖。

## Commands

- Build: `npm run build`
- Test: `npm test`
- Browser verification: `npm run test:browser`
- Story tests for settings surface: `npm run storybook:test`
- Server: `npm run server`

## Project Structure

- `server/index.mjs`: 4400 API 路由；LAN 访问复用既有 listener，沿用其 `HOST` 参数
- `server/repository.mjs`: SQLite 配置持久化
- `server/opencode.mjs`: OpenCode HTTP API 适配和响应校验
- `ui/library/`: 配置界面
- `tests/`: HTTP mock 和配置持久化验证

## Code Style

沿用当前服务的 ESM、原生 HTTP、`{value}`/结构化 `{error}` 响应、SQLite repository 事务和简洁 React 设置面板。OpenCode 外部响应在适配边界校验，只暴露项目 ID/名称及可用 Agent ID/名称。

## Testing Strategy

HTTP mock 覆盖设置启停和 SQLite 重启持久性、连接失败、项目/Agent 发现和畸形响应拒绝。设置、派发和状态使用同一持久配置。UI Story 覆盖关闭、缺配置、连接错误和启用。测试验证设置 LAN HOST 后，可由局域网客户端经 4400 访问。

## Boundaries

- Always: 默认关闭；配对凭据只留在服务端；优先选择当前工作区；用户通过稳定 appinfo 身份登记项目、工作目录和 Agent 绑定。
- Ask First: 引入依赖。
- Never: 自动启动/修改用户 OpenCode 服务；在日志或 UI 回显凭据。项目发现只返回 ID 与名称；已登记的工作目录在设置与任务中可见。

## Success Criteria

- 用户可在 Annotation All 中一键配对、核对匹配到的项目和主控 Agent，并显式开启或关闭集成。
- 未配置/未启用时没有自动任务派发；旧反馈发送功能仍然工作。
- 设置写入 SQLite，重启后保持。
- 配置和任务仅走现有 4400 端口，不新增监听器或认证机制；LAN 监听复用现有 `HOST` 启动配置。

## Out of Scope (Deferred)

- 多 OpenCode 服务器与 OpenCode 服务端密钥管理。
- Agent 权限策略编辑。

## Open Questions

- 配置和 Agent 任务 API 共用唯一的 Annotation All server 和 4400 端口；没有单独的服务或监听器。
