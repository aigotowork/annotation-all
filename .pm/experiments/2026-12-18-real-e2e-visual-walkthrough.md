# 2026-12-18 · 真实端到端全场景走查与视觉巡检报告（Phase 1 & Phase 2 终验）

## 走查环境与链路

- **服务端**：`node bin/annotation-all.mjs start --host 0.0.0.0 --port 4491`，经局域网地址 `http://192.168.10.4:4491/library/` 访问。
- **浏览器**：真实 Chromium（1440×900），全程监听 `console` 错误、`pageerror` 与 4xx/5xx 请求。
- **端到端覆盖场景**：
  1. **多框架采集**：Vue 3 组件（`PayButton` → `CheckoutPage`，`src/components/PayButton.vue`）与 Web Component Shadow DOM（`order-card >>> button`）真实运行 `inspect.js` 校验通过。
  2. **SSE 实时推送（无刷新）**：控制中心保持打开状态，外部执行 `annotation-all submit` → 收件箱自动出现 `#100`；执行 `progress` → 状态自动变「处理中」；执行 `artifact` + `report` → 状态自动变「等待审查」并直接呈现 Before/After 对比器。
  3. **外部 Agent 零样板 CLI 闭环**：`submit` → `handoff` → `pull --out-dir`（自动下载授权截图）→ `progress` → `artifact` → `report` 全通。
  4. **人类验收交互**：滑块对比 / 并排对比切换 → 逐条 `feedbackId` 标记已验收 → 整单「确认已解决」→ 切换「应用与路由」查验效能看板（`首轮通过率 100% · 平均修复 0 分钟 · 存储 1 提交 / 1 验证图 / 0.03 MiB`）→ 切换「接入与诊断」→ 返回收件箱「清理已解决」弹窗二次确认 → 列表归零。
  5. **运维 CLI**：活库执行 `doctor`（OK）、`backup`（SQLite 热备落盘）、`gc`（清理 3 条幂等回执）。

## 走查暴露的 4 处真实缺陷与根因修复

| 发现问题 | 根因层级 | 根因定位与修复 |
| --- | --- | --- |
| `DialogShell` 二次确认弹窗底部「取消 / 确认清理」被折叠进 `...` 溢出菜单 | **契约 / 原语** | `ui/library/index.jsx` 传给 `DialogShell` 的 `actions` 缺 `priority`，被 `ActionBarPolicy` 归入 `overflow`；同时 `AdaptiveActionBar` 将无图标的 `inline` 按钮强行渲染为圆形 `IconButton`。修复：为 `AdaptiveActionBar` 增加纯文本 `secondaryButton` 渲染分支，并给确认弹窗显式声明 `priority: "inline"` 与 `priority: "primary"` |
| 空读区右侧空白，未显示「尚未选择反馈」占位 | **模型** | `WorkspaceLayout` 判断 `children || <Empty>` 时，React 传入的 `false` 数组表达式为 truthy。改为按 `reading ? children : <Empty>` 判定 |
| Before/After 滑块对比器宽容器两侧出现白边 | **样式** | `.compare-frame` 原为 `width: 100%` + `object-fit: contain` 导致背景留白。改为 `width: fit-content; margin: 0 auto` 紧贴图片实际比例 |
| 控制中心页面请求 `/favicon.ico` 报 404 控制台错误 | **细节** | `extension/library/index.html` 补充内联 SVG favicon，控制台 0 报错 |

## 复验结论

修复后重跑完整端到端走查并逐张复审 6 张截图（收件箱 SSE 实时入队、Before/After 滑块对比、并排对比、路由与效能看板、接入指南、批量清理弹窗），**全部 10 项断言通过、视觉层级清晰、0 JS/网络报错**。
