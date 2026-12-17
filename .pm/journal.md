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
2. **T-303（P0）**：无扩展采集与提单 CLI 一体化，抹平 Headless Agent 体验断层。
3. **T-302 / T-304**：拆分 `ui/library/opencode.jsx`、提供目录自动候选、修复跨机配对与补齐逐条 `feedbackId` 验收。
4. **T-204 / M4**：清理锁文件镜像污染与外部 tarball，落地 `TargetAdapter` 并跑通 4 类异构项目与陌生 Agent 盲测。

