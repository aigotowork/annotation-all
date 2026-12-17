# 反馈交付体系

Annotation All 将“页面采集草稿”与“冻结交付给 Agent 的任务”严格分离：用户先在跨页流程中收集元素、评论、布局变化、截图与文件，再按场景选择复制、保存或发送。

## 1. 一条反馈包含什么

- 评论正文与一个或多个页面目标（支持开放 Shadow DOM 与同源 iframe）；
- DOM 定位器、可见文本、尺寸、样式快照与 React 组件路径/源码摘要；
- 目标自带的 React 诊断数据（props / state / hooks，属于目标自身，不生成冗余子资源）；
- 截图（含编号与图片标注）及用户附加的图片/文件；
- 布局编辑、线框草稿与手绘笔迹；
- 提交页面的 `window.appinfo` 应用身份快照。

发送策略（默认包含图片/文件与 React 诊断，可开启「自动发送」与「发送前确认范围」）在工具栏设置与扩展选项中统一配置。未授权的附件与诊断不会进入交付快照，图片仅交付成品不含原图。

## 2. 复制、保存与发送

| 操作 | 行为 | 适用场景 |
| --- | --- | --- |
| **复制反馈** | 在线时同步当前草稿并复制带本机资源与附件链接的 Markdown（不轮换草稿、不创建任务）；离线时复制纯 Markdown | 快速贴进聊天、Issue、PR 或手动交给任意助手 |
| **完成并保存批注** | 将当前草稿发布为本机库根资源并开启新编号空草稿 | 留存评审记录，后续在控制中心继续编辑或再发起发送 |
| **发送反馈** | 冻结当前版本为不可变快照（`Submission`），同步到本机服务并创建权威任务（`FeedbackTask`） | 路由给 OpenCode 自动修复、跟踪状态并验收闭环 |

## 3. 离线优先与幂等同步

扩展使用 IndexedDB 维护离线草稿、已发布副本与同步队列。断网或本机服务未启动时仍可正常标注、截图与保存；服务恢复后按顺序自动同步，每次写入携带稳定 `Idempotency-Key` 与版本戳，网络中断重放不会产生重复记录，并发修改保留冲突双方。

## 4. OpenCode 自动路由与闭环验收

启动本机服务（默认 `http://127.0.0.1:4400/library/`，跨设备使用 `HOST=0.0.0.0 npm run server`）后，交付闭环按以下链路推进：

```text
页面标注（带 window.appinfo）→ 发送冻结快照 → 按应用绑定路由 → 派发 OpenCode 主控会话
    → Agent 拉取任务与附件并修复验证 → 逐条回写回复（review）→ 人类在控制中心验收（resolved / continue）
```

### 任务状态机（唯一真相源）

控制中心 **反馈收件箱** 直接展示服务端任务状态（不再维护浏览器本地 `localStorage` 待办队列）：

- `unbound`：页面未声明 `window.appinfo` 或尚未在 **应用与路由** 中绑定目标项目；可在控制中心补绑后一键派发。
- `queued` / `dispatched` / `running`：已入队、已投递到 OpenCode 会话或 Agent 正在执行（收件箱提供直达 OpenCode 会话的链接）。
- `blocked` / `failed`：需要人类补充信息或派发/执行失败，支持补充说明后继续或重试。
- `review`：Agent 已提交修复摘要并覆盖全部 `feedbackId` 的逐条回复，等待人类验收。
- `resolved`：人类点击「确认已解决」后最终完成。

### Agent 读取与回写方式

每次派发轮次签发唯一的 12 位能力链接 `/api/v1/agent/tasks/<token>`（新一轮开始后旧链接自动失效）：

1. **自包含派发与自托管指南（零全局污染）**：派发到 OpenCode 的半结构化 Prompt 已包含完整 5 步执行与回写协议，并附带服务端 `/api/v1/agent/guides/*.md` 按需指南地址，无需向全局 `~/.config/opencode/skills/` 写入任何配置。
2. **OpenCode 原生插件（可选增强）**：加载 `opencode-plugin/` 后，Agent 可使用结构化工具 `annotation_get_task`、`annotation_download_attachment`、`annotation_report_progress`、`annotation_submit_report`；未加载时直接通过标准 HTTP/`curl` 能力链接完成全部流程。
3. **外部 Agent 任务包（跨平台闭环）**：在控制中心任意已提交反馈（含 `unbound`）点击「复制 Agent 任务包」，即可粘贴给 Claude Code、Cursor、Codex 等外部 Agent，外部 Agent 完成修复后同样可向能力链接回写进度与逐条报告进入 `review`。

> 当 Agent 在真实浏览器中验证修复效果时，可结合 `skills/annotation-all-operator/SKILL.md` 调用 `window.annotation.toolbar.setPaused(true)` 暂停标注层，避免覆盖层拦截真实页面点击。

## 5. 延伸阅读

- 完整协议与接口定义：[`server/design.md`](../server/design.md)
- 系统架构与双向 Agent 设计：[`docs/ARCHITECTURE.md`](ARCHITECTURE.md)
- 资源地址与模型：[`design.md`](../design.md)
