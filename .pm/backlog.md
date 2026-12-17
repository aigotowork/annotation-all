# Annotation All 问题池（Backlog）

> 任何在审视、开发、走查或 Agent 实验中发现的问题，必须第一时间录入本表，标明严重度、根因层级（`模型` / `契约` / `路线` / `方法论`）与明确去向。

| ID | 问题 | 发现维度 / 位置 | 严重度 | 根因层级 | 根因分析 | 状态 / 去向 |
| --- | --- | --- | --- | --- | --- | --- |
| B-001 | `extension/annotator.js` 与 `extension/image-editor.js` 为巨型过程式单体 | 架构 · `extension/annotator.js`, `extension/image-editor.js` | **P0** | 模型 | 抽离 `capture/dom-capture.js`、`overlay-dom.js`、`overlay-views.js`、`image-editor-style.js`、`image-editor-canvas.js`（`annotator.js` 2216→1606 行，`image-editor.js` 1136→634 行），采集/视图/画布与会话控制器边界清晰 | **closed** · M1 (T-105) |
| B-002 | 扩展侧 `react-inspection.js` 与无扩展 `agent-inspect.js` 各自维护一套 React Fiber 采集实现 | 架构 · `extension/capture/` | **P1** | 契约 | 未提炼共享的 Fiber/DOM 采集核心模块，两份逻辑易漂移 | **closed** · 抽离 `extension/capture/fiber-core.js` |
| B-003 | OpenCode 配置残留单引擎（`url`/`token`）与多引擎（`engines[]`）双轨字段 | 架构/遗留 · `server/agent-tasks.mjs`, `server/agent-api.mjs`, `ui/library/opencode.jsx` | **P1** | 模型 | 引入多引擎时为兼容旧结构保留顶层字段 | **closed** · 全链路收口单一 `engines[]` |
| B-004 | `server/agent-api.mjs`（473 行）与 `server/agent-tasks.mjs`（615 行）职责过载 | 架构 · `server/agent-api.mjs`, `server/agent-tasks.mjs` | **P1** | 模型 | HTTP 路由、配对、引擎管理、绑定校验、后台轮询与持久化混杂 | **closed** · 拆出 `opencode-registry.mjs` 与 `task-dispatcher.mjs` |
| B-005 | 服务端派发与前端刷新完全依赖多层定时轮询 | 架构 · `server/task-dispatcher.mjs`, `ui/library/*.jsx` | **P1** | 路线 | 服务端已事件唤醒；前端收敛轮询频率、非活跃态停止轮询且关闭后台标签页轮询 | **closed** · 服务端事件唤醒 + 前端按需降频/停后台轮询 |
| B-006 | `SqliteResourceRepository` 全局串行锁覆盖只读请求 | 架构 · `server/repository.mjs` | **P2** | 模型 | WAL 模式下通过 `AsyncLocalStorage` 拆分独立只读连接 `#readDb` 与 `#readQueue`，只读请求不再阻塞在异步写事务后 | **closed** · `tests/repository-wal.test.mjs` 验证通过 |
| B-007 | 无扩展 Agent（Headless/Playwright）采集与提交链路门槛高，与扩展体验割裂 | 使用场景 · `bin/annotation-all.mjs`, `server/agent-prompt.mjs` | **P0** | 路线 | 缺少无扩展一键采集提单 CLI 封装，Agent 需手写注入与 JSON 拼接 | **closed** · 新增 `annotation-all submit` CLI 并通过端到端测试 |
| B-008 | 跨主机/Docker 部署下本机 `opencode pair` 受 `localRequest` 限制；扩展选项仅支持 IPv4 不支持主机名 | 使用场景 · `server/opencode-registry.mjs`, `ui/options.jsx` | **P1** | 路线 | 主机名与局域网本机配对均已放行 | **closed** · 主机名与局域网配对均已修复 |
| B-009 | 非 React 页面（Vue/原生 HTML/Canvas/跨源 iframe）与 Portal/Modal 动态节点定位退化 | 使用场景 · `extension/capture/`, `docs/contracts/target-evidence-contract.md` | **P1** | 契约 | 落地 `TargetAdapterRegistry` + `CanvasSceneAdapter` + `CrossOriginFrameAdapter` 并接入 `inspect.js` | **closed** · `extension/capture/target-adapters.js` |
| B-010 | 缺少可选的运行时 Console Error / Failed Network 证据采集 | 使用场景 · `extension/capture/` | **P2** | 路线 | 落地 `RuntimeEvidenceCollector` 并暴露 `installRuntimeCollector` / `readRuntimeEvidence` | **closed** · `extension/capture/target-adapters.js` |
| B-011 | 治理文档多头并存且相互冲突（`tasks/plan.md`、`tasks/todo.md` 混写临时机与 `genimages`） | 历史遗留 · `tasks/` | **P0** | 方法论 | 缺乏唯一治理工作台，历史过程文档未收口清理 | **closed** · 已删除 `tasks/` 并统一归口 `.pm/` |
| B-012 | `scripts/build-site.mjs` 硬编码旧版 ZIP SHA-256；`docs/deployment-docker.md` 写死 `192.168.10.9`、`49374`、`app_annotation-data` | 历史遗留 · `scripts/build-site.mjs`, `docs/deployment-docker.md` | **P0** | 契约 | 发版流程未自动化派生校验和；部署文档混入测试机参数 | **closed** · 动态清单校验 + 去硬编码中文文档 |
| B-013 | 工作区滞留 50+ 未提交改动，根目录混放本地 SQLite 文件 | 历史遗留 · repo root | **P1** | 方法论 | 缺少阶段性 Git 检查点与清晰发版边界 | **closed** · commit `82ba732` + 清理根目录 SQLite |
| B-014 | 残留多处过渡兼容补丁（`#migrateRootHeaders`、`ALTER TABLE message_id`、`annotation.autoSubmit` 双消息） | 历史遗留 · `server/repository.mjs`, `server/agent-tasks.mjs`, `extension/background.js` | **P1** | 契约 | 演进中保留了向后兼容补丁，未在同一次变更中彻底收敛 | **closed** · 全部清除并通过全量测试 |
| B-015 | 官网 `site/index.html` 与 `site/app.js` 仍停留在旧版 MCP/SSE/Webhook 叙事 | 历史遗留 · `site/` | **P2** | 路线 | 代码演进后未同步刷新对外站点 | **closed** · 全量对齐 V2 叙事并通过 `build:site` |
| B-016 | 缺少零克隆分发闭环（无 npm 发布清单、无扩展 ZIP 打包脚本、无多文件版本号一致性校验） | 功能缺失 · `package.json`, `extension/manifest.json`, `opencode-plugin/package.json` | **P0** | 路线 | 仍假设用户 `git clone` + `npm run build` | **closed** · `check:versions` + `package:extension` + `npm pack` 就绪 |
| B-017 | 文档/UI 文案与真实契约不匹配（`README.md` 与 `page-api.d.ts` 冲突；`opencode.jsx` 漏列第 5 个插件工具） | 设置/契约不匹配 · `README.md`, `ui/library/opencode.jsx` | **P1** | 契约 | 契约变更后未同步校验所有文档与界面文案 | **closed** · 全部对齐 |
| B-018 | 服务端缺少存储生命周期管理（无备份/GC CLI） | 功能缺失 · `bin/annotation-all.mjs` | **P1** | 模型 | 长期运行会导致 SQLite 持续膨胀，备份恢复停留在手工命令 | **closed** · 新增 `backup` / `gc` CLI 并测试通过 |
| B-019 | 多条 `feedbackId` 仅支持整单验收/返工，缺少逐条验收状态 | 功能缺失 · `server/agent-tasks.mjs`, `ui/library/delivery.jsx` | **P2** | 模型 | 新增 `agent_feedback_decisions` 表、`resolve_item`/`reopen_item` 契约与控制中心逐条验收按钮 | **closed** · 服务端 + 契约 + UI + 单测全通 |
| B-020 | 扩展选项页 `ui/options.jsx` 无连通性测试且使用原生 `window.confirm` | 交互不友好 · `ui/options.jsx` | **P1** | 路线 | 改主机/端口后无法即时验证 | **closed** · 新增一键「测试连接」与内联二次确认 |
| B-021 | 控制中心 `ui/library/opencode.jsx`（716 行）配置心智偏重，工作目录需手工输入绝对路径 | 交互不友好 · `ui/library/opencode.jsx` | **P1** | 路线 | 接入指南与路由表单混杂且强制手填目录 | **closed** · 拆出 `integration-guide.jsx`，目录可留空默认项目根目录 |
| B-022 | 控制中心使用阻塞式原生 `window.confirm` | 交互不友好 · `ui/library/index.jsx` | **P1** | 路线 | 缺少统一的非阻塞二次确认 Dialog 原语 | **closed** · 替换为设计系统 `DialogShell` |
| B-023 | 强耦合 OpenCode V2 私有内部 API，无版本能力探测 | 外部依赖 · `server/opencode.mjs` | **P0** | 契约 | 直接把上游内部实现写死，升级缺乏握手检测 | **closed** · 新增 `OpenCodeClient.probe()` 与版本校验 |
| B-024 | `Dockerfile` 单阶段打入全部 devDependencies；`package.json` 依赖外部 GitHub tarball `storyfeedback` | 外部依赖 · `Dockerfile`, `package.json` | **P1** | 路线 | 两阶段零 `node_modules` Docker 已落地，ADR-002 明确 `storyfeedback` 隔离于开发期 Storybook | **closed** · 多阶段 Docker + ADR-002 |
| B-025 | `package-lock.json` 混入私有镜像源 URL；扩展 `<all_urls>` 权限在商店审核面临高阻力 | 外部依赖 · `package-lock.json`, `docs/chrome-web-store-review.md` | **P1** | 路线 | 418 处私有镜像源替换为官方 npm registry，补齐商店权限最小化与零云端隐私审核文档 | **closed** · 锁文件洁净 + 商店审核说明就位 |
