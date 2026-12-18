# Annotation All 迭代日志（Journal）

## 2026-12-18 · Round 0：建立 `.pm/` 治理体系与首轮全面审视

### 本轮完成
- 批量通读仓库全貌（`README.md`、`design.md`、`server/design.md`、`PRODUCT.md`、`package.json`、`extension/`、`server/`、`ui/`、`opencode-plugin/`、`bin/`、`scripts/`、`Dockerfile`、`tasks/`、`docs/`）。
- 运行基线工程校验：`npm test`（41/41 通过）、`npm run storybook:typecheck`（0 错误）。
- 参考 `~/longcode/hisaas/.pm/` 建立 Annotation All `.pm/` 唯一治理工作台（`README.md`、`methodology.md`、`charter.md`、`roadmap.md`、`backlog.md`、`tasks.md`、`journal.md`、`milestones/M0~M4.md`、`decisions/ADR-001`），并将行为约定同步到根目录 `AGENTS.md`。

### 系统性审视发现（核心结论）
1. **协议与闭环底座已成型，但结构债与分发债已成最大瓶颈**：核心资源模型（`ResourceAddress`/`ResourceGraph`）、不可变快照与任务状态机设计很扎实，但扩展主脚本（`annotator.js` 2216 行、`image-editor.js` 1136 行）与服务端协作模块（`agent-api.mjs` + `agent-tasks.mjs` 1088 行）在快速迭代中膨胀，且残留多处双轨兼容代码。
2. **对外产品化与环境洁净度有明显断层**：`scripts/build-site.mjs` 硬编码旧校验和、`docs/deployment-docker.md` 写死具体测试机 IP、`Dockerfile` 把全量 devDependencies 打入镜像、`package.json` 未开放 npm CLI 分发、扩展选项页未接入设计系统。
3. **外部依赖脆弱点需提前立契约隔离**：`server/opencode.mjs` 与 `bin/annotation-all.mjs` 对 OpenCode V2 内部路径、ID 格式和 CLI stdout 正则强耦合，缺乏能力探测与优雅降级。
4. **治理入口分裂**：`tasks/plan.md`、`tasks/todo.md`、`docs/analysis/*` 与真实代码进度脱节，已通过 ADR-001 统一收口到 `.pm/`。

### 下一步
- 与用户确认当前工作区 50+ 未提交改动的处理方式（先做 Git 检查点 commit），随后按 M1 → M2 → M3 → M4 批量推进。

## 2026-12-18 · Round 1：M1–M3 核心架构、分发、运维与交互收口

### 本轮完成
- **Git 检查点与治理清零**：提交基线检查点 `82ba732`，删除过时 `tasks/plan.md`、`tasks/todo.md` 与根目录遗留 SQLite 文件。
- **架构收口与去双轨（M1）**：
  - 抽离 `extension/capture/fiber-core.js`，统一扩展侧 `react-inspection.js` 与无扩展侧 `agent-inspect.js`（由 `/api/v1/agent/guides/inspect.js` 自动拼接提供）。
  - 彻底收口 OpenCode 配置为单一 `engines[]` 模型，移除顶层 `url`/`token` 双轨读写与 `#migrateRootHeaders`、`ALTER TABLE message_id`、`annotation.autoSubmit` 双消息等过渡补丁。
  - 拆分服务端职责：新增 `server/opencode-registry.mjs` 与事件唤醒式 `server/task-dispatcher.mjs`，对齐 `README.md`、`server/design.md` 与 `ui/library/opencode.jsx` 契约文案。
- **外部依赖隔离与零摩擦分发（M2）**：
  - 新增 `OpenCodeClient.probe()` 协议版本与能力探测（拒绝 `< 2.x` 并返回明确错误码 `OPENCODE_UNSUPPORTED_VERSION`）。
  - 重构 `Dockerfile` 为两阶段纯 Node 24 零 `node_modules` 镜像并加入 `HEALTHCHECK`；重写 `docs/deployment-docker.md` 去除临时机硬编码。
  - 新增 `scripts/package-extension.mjs`（校验 `package.json` / `extension/manifest.json` / `opencode-plugin/package.json` 版本一致并生成 ZIP + SHA-256），升级 `scripts/build-site.mjs` 动态校验；`package.json` 开放 `files`/`prepack` 并通过 `npm pack --dry-run`（603.7 kB）。
- **交互打磨、运维 CLI 与官网对齐（M3/M4）**：
  - 新增 `annotation-all backup`（SQLite Online Backup API）与 `annotation-all gc`（清理失效回执与孤立附件）。
  - 扩展选项页与服务端支持 `localhost` / `*.local` 主机名，选项页新增一键「测试连接」与内联确认，控制中心全部 `window.confirm` 替换为设计系统 `DialogShell`。
  - 刷新官网 `site/index.html` 与 `site/app.js`，彻底清除旧版 MCP/SSE/Webhook 叙事。

### 真实验证证据
- `npm run check:versions`: `Versions aligned: v0.2.0`
- `npm run package:extension` + `npm run build:site`: ZIP 612,228 B + SHA-256 一致，`site/` 旧 MCP/SSE/Webhook 0 命中
- `npm test`: **42/42 pass**（含新增 `backup`/`gc`/`localhost`/`probe()` 测试）
- `npm run storybook:typecheck`: 0 errors
- `npm run test:browser`: **9/9 pass**（修复 `annotation-evidence.test.mjs` 浏览器启动通道）

### 下一批次重点
1. **T-105（P0）**：拆分 `extension/annotator.js`（2216 行）与 `extension/image-editor.js`（1136 行）领域控制器。
2. **T-304**：补齐逐条 `feedbackId` 验收状态流转与 UI。
3. **T-204**：清理锁文件镜像源污染与开发期外部 tarball 风险。
4. **M4（T-401 ~ T-403）**：落地运行时 `TargetAdapter` + 可选 Console/Network 证据采集，执行 4 类异构项目接入与陌生 Agent 盲测，完成连续两轮收敛终审。

## 2026-12-18 · Round 2：T-302 / T-303 落地（无扩展提单 CLI、路由拆解、局域网配对）

### 本轮完成
- **T-302（B-008, B-021）**：将 `IntegrationGuide` 拆分为独立 `ui/library/integration-guide.jsx`；应用绑定表单的工作目录允许留空（默认使用所选 OpenCode 项目根目录）；`server/opencode-registry.mjs` 的 `localPairLink` 放行可信局域网内发起服务端本机配对。
- **T-303（B-007）**：`bin/annotation-all.mjs` 新增 `annotation-all submit` 命令，支持 `--file <json>` 或 `--target/--comment/--selector/--screenshot/--app-id/--name` 自动编码截图 base64 并直投 `/api/v1/agent/submissions`。
- **验证证据**：`npm run check:versions`、`npm run build`、`npm test`（42/42，含新增 CLI `submit` 端到端断言）、`npm run storybook:typecheck`、`npm run test:browser`（9/9）全绿。

## 2026-12-18 · Round 3：T-105 首刀解耦与 T-401 运行时适配器落地

### 本轮完成
- **T-105（B-001 进行中）**：从 `extension/annotator.js` 抽离 `extension/capture/dom-capture.js`（视口几何、`bounds`、`selectorFor`、`ElementLocator`、`elementDetails`、`elementAt`），降低单体耦合。
- **T-401（B-009, B-010）**：落地 `extension/capture/target-adapters.js`（`TargetAdapterRegistry`、`CanvasSceneAdapter`、`CrossOriginFrameAdapter`、`RuntimeEvidenceCollector`），同时接入扩展注入链与自托管 `/api/v1/agent/guides/inspect.js`，补齐 `tests/target-adapters.test.mjs`。
- **验证证据**：`npm run check:versions`、`npm run build`、`npm test`（44/44）、`npm run storybook:typecheck`、`npm run test:browser`（9/9）全绿。

## 2026-12-18 · Round 4 & 5：方法论自检、M2/M3/M4 收敛与异构/干净分发实测

### 本轮完成
- **方法论自检与升级**：修正 `.pm/methodology.md` 第 7 条，明确禁止批次间停下来汇报等待确认，形成连续自主推进闭环。
- **M1 / M3 收口（commit `bdfa36e`）**：
  - 抽离 `extension/overlay-dom.js`（含 `imageThumbnail`、`createRegionPicker`、`placePanel` 等）与 `extension/image-editor-style.js`，`annotator.js` 降至 1939 行、`image-editor.js` 降至 736 行。
  - 落地逐条 `feedbackId` 验收（`agent_feedback_decisions` 表、`resolve_item`/`reopen_item` 契约与控制中心按钮）。
  - 控制中心前端轮询降频并在非活跃态/后台标签页停止轮询。
- **M2 / M4 收口**：
  - 标准化 `package-lock.json` 418 处 `mirrors.tencent.com` 为 `registry.npmjs.org`，写入 `ADR-002` 与 `docs/chrome-web-store-review.md`。
  - 实测 `npm pack` 解压到干净隔离目录启动服务、`doctor`、`submit`、外部 Agent 闭环、`backup`/`gc` 全通（611.3 kB，零 `node_modules`）。
  - 新增永久浏览器回归测试 `tests/browser/heterogeneous-intake.test.mjs`（严格 CSP Monorepo + 非 React Portal/Canvas/跨源 iframe + 404 运行时错误采集），暴露并回写「严格 CSP 页面须用 `page.addInitScript` 注入 `inspect.js`」到自托管指南与 Prompt。

### 全量门禁证据（8/8 全绿）
- `npm run check:versions`：v0.2.0 三端一致
- `npm run build` + `npm run package:extension`（617,245 B）+ `npm run build:site`
- `npm test`：**44/44 pass**
- `npm run storybook:typecheck`：0 errors
- `npm run storybook:test`：**23 files, 130/130 pass**
- `npm run test:browser`：**10/10 pass**

## 2026-12-18 · Round 6：M1 彻底清零、浏览器测试死锁根治与 Phase 2（M5–M7）整体规划

### 本轮完成
- **清零 B-006**：`server/repository.mjs` 在 WAL 模式下基于 `AsyncLocalStorage` 引入独立只读连接 `#readDb` 与 `#readQueue`，新增 `tests/repository-wal.test.mjs` 验证只读请求不再阻塞在异步写事务后。
- **清零 B-001（T-105 / M1 关门）**：抽离 `extension/image-editor-canvas.js`（`image-editor.js` 降至 634 行）、`extension/overlay-views.js` 与 `dom-capture.js` 锚点序列化（`annotator.js` 降至 1606 行），更新 `extension/background.js` 注入链与 `ImageEditorHarness.tsx`。
- **根治浏览器测试 20 分钟挂起**：定位 `tests/browser/annotation-evidence.test.mjs` 中 `t.after(server.close)` 先于 `t.after(browser.close)` 注册，因 `node:test` 按 FIFO 执行清理钩子，`server.close()` 死等 Chromium HTTP keep-alive 连接释放。合并清理钩子并调用 `server.closeAllConnections?.()`，同时在 `package.json` 的 `test:browser` 增加 `--test-timeout=60000`。
- **Phase 2 整体架构路线（M5–M7）**：跳出“发现一点修一点”，围绕「最高效迭代、维护与设计使用」落盘 M5（SSE 实时事件流 + Before/After 滑块对比 + 收件箱治理）、M6（Vue/WC 适配器 + 跨 Agent 统一 CLI + 页内复验叠加层）、M7（架构适配度门禁 `check:arch` + CI/CD 自动发版 + 效能健康看板）。

### 全量门禁证据
- `npm test`：**45/45 pass**
- `npm run storybook:typecheck`：0 errors
- `npm run storybook:test`：**23 files, 130/130 pass**
- `npm run test:browser`：**10/10 pass**（32.4s）

## 2026-12-18 · Round 7 & 8：Phase 2（M5–M7）全面落地与最终收敛

### 本轮完成
- **M5（实时双向状态与极致验收体验）**：
  - 新增 `server/event-bus.mjs` 暴露 `GET /api/v1/events` SSE 事件流并在 `server.close()` 主动断开长连接；控制中心 `ui/library/index.jsx` 与 `delivery.jsx` 切换为 `EventSource` 实时失效，消除 Web 控制中心定时轮询。
  - 新增 `ui/library/before-after.jsx` 滑块/并排/网格三视图 Before/After 对比器；收件箱 `ui/catalog.jsx` 新增「清理已解决」批量清理（`DialogShell` 确认）。
- **M6（多框架采集生态与跨 Agent 零摩擦接入）**：
  - `extension/capture/target-adapters.js` 新增 `VueComponentAdapter`（Vue 3/2 层级与 `__file` 源码定位）与 `WebComponentAdapter`（Shadow Host 链与 `slot`）。
  - `bin/annotation-all.mjs` 新增外部 Agent 零样板闭环 CLI：`pull`（支持 `--out-dir` 下载附件）、`progress`、`artifact`、`report`，并同步 `skills/annotation-all-resolver/SKILL.md`。
  - `extension/annotator.js` 与 `extension/page-api.d.ts` 新增页内复验接口 `session.delivery()` 与 `session.decide()`。
- **M7（架构自守护与自动化发布流水线）**：
  - 新增 `scripts/check-arch.mjs`（`npm run check:arch`），首次运行即捕获并清零 `site/` 中残留的 `data-output="mcp"` / `buildMcpOutput` 标识符。
  - 新增 `.github/workflows/ci.yml` 与 `.github/workflows/release.yml`。
  - `server/agent-tasks.mjs#stats()` 扩展首轮通过率、平均修复耗时与 SQLite/Blob 存储健康统计，接入控制中心 `ui/library/opencode.jsx`。

### 最终收敛全量门禁证据（9/9 全绿）
- `npm run check:arch`：0 regressions
- `npm run check:versions`：v0.2.0
- `npm run build` + `npm run package:extension`（623,215 B）+ `npm run build:site`
- `npm test`：**47/47 pass**
- `npm run storybook:typecheck`：0 errors
- `npm run storybook:test`：**23 files, 130/130 pass**
- `npm run test:browser`：**10/10 pass**（25.5s）

## 2026-12-18 · Round 9：真实端到端全场景走查、视觉缺陷根治与远端发布

### 走查发现与根因修复
- 搭建真实局域网（`192.168.10.4`）端到端走查，覆盖 Vue 3 / Web Component 采集、SSE 零刷新推送、外部 Agent CLI 全闭环（`submit`/`pull`/`progress`/`artifact`/`report`）、Before/After 滑块与并排对比、逐条验收、效能看板、批量清理弹窗与 `doctor`/`backup`/`gc`。
- 真实视觉走查捕获并根治 4 处单测未覆盖的体验缺陷：
  1. `AdaptiveActionBar` 支持纯文本 `inline` 按钮（`secondaryButton`），修复 `DialogShell` 确认弹窗动作被折叠到 `...` 菜单的问题。
  2. `WorkspaceLayout` 修复空读区渲染条件（`reading ? children : <Empty>`）。
  3. `.compare-frame` 改为 `width: fit-content; margin: 0 auto`，消除滑块对比器两侧白边。
  4. `extension/library/index.html` 补充内联 SVG favicon，消除 `/favicon.ico` 404 报错。
- 实验报告落盘 `.pm/experiments/2026-12-18-real-e2e-visual-walkthrough.md`。







