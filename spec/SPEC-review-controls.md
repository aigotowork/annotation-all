# Spec: Agent Review Controls — V1

## Objective

在 Annotation All 的现有发送回执中显示任务统计、状态、Agent 回复与处理摘要；用户可补充要求、重试失败任务或确认解决。

## Tech Stack

React 19、TanStack Query、现有素材库设计系统、V1 library transport 和已登记 OpenCode。

## Commands

- Build: `npm run build`
- Unit tests: `npm test`
- Browser tests: `npm run test:browser`
- Storybook: `npm run storybook:test`

## Project Structure

- `ui/library/delivery.jsx` and `.js`: 反馈回执与审查动作
- `ui/library/opencode.jsx`: 服务端 OpenCode 配置与队列统计；管理员配置入口挂在现有素材库 4400 页面的工具菜单中，不启动新的服务。
- `ui/library/index.jsx`: 设置入口
- `ui/stories/02-Overlay-Components/`: 可操作状态 fixture
- `tests/browser/published-delivery.test.mjs`: 真实浏览器验收路径

## Code Style

沿用收件箱的行式密度与现有按钮、查询缓存和 Shadow DOM tokens。远程状态通过 TanStack Query 轮询，不由 fixture 模拟真实 Agent。

## Testing Strategy

Story 覆盖关闭、空配置、queued/running/blocked/review/resolved/failed/error。测试 in-process 与 HTTP 状态查询、补充要求、失败重试和解决；服务重启后 UI 状态不变，错误轮次和会话 ID 不能推进任务。配置 UI 与 Agent 配置读取共享持久状态。

## Boundaries

- Always: 配置面板表达默认关闭；任务状态和个人待办状态分别显示；Agent 完成必须由用户审查。
- Ask First: 自动关闭、Agent 自动接受权限请求、将用户意见发给其他项目。
- Never: 用颜色单独表示状态；UI 展示已解决但服务端未持久化；故事状态冒充实际处理回执。

## Success Criteria

- 用户在 4400 素材库可配置/禁用 OpenCode 并看到项目级任务数；Agent 链接以显式配置的 Annotation All URL 生成。
- 原反馈回执实时展示 Agent 状态、报告和逐条回复。
- 用户可以继续要求、重试和确认解决；个人处理标记不受影响。
- 默认关闭时旧 UI 无额外派发行为。

## Out of Scope (Deferred)

- 自定义完整 system prompt editor、用户/团队权限管理、通知推送。

## Open Questions

- 无；首版使用固定版本化提示词模板，后续依据实际报告完善。
