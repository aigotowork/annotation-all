# Annotation All 问题池（Backlog）

> 任何在审视、开发、走查或 Agent 实验中发现的问题，必须第一时间录入本表，标明严重度、根因层级（`模型` / `契约` / `路线` / `方法论`）与明确去向。

| ID | 问题 | 发现维度 / 位置 | 严重度 | 根因层级 | 根因分析 | 去向 |
| --- | --- | --- | --- | --- | --- | --- |
| B-001 | `extension/annotator.js`（2216 行）与 `extension/image-editor.js`（1136 行）为巨型过程式单体 | 架构 · `extension/annotator.js`, `extension/image-editor.js` | **P0** | 模型 | 工具栏桥接、选区、评论卡、画笔、布局与跨世界 API 绑定混在单文件，缺少领域控制器边界，难以测试和演进 | M1 |
| B-002 | 扩展侧 `react-inspection.js` 与无扩展 `agent-inspect.js` 各自维护一套 React Fiber 采集实现 | 架构 · `extension/capture/` | **P1** | 契约 | 未提炼共享的 Fiber/DOM 采集核心模块，两份逻辑易漂移 | M1 |
| B-003 | OpenCode 配置残留单引擎（`url`/`token`）与多引擎（`engines[]`）双轨字段 | 架构/遗留 · `server/agent-tasks.mjs`, `server/agent-api.mjs`, `ui/library/opencode.jsx` | **P1** | 模型 | 引入多引擎时为兼容旧结构保留顶层字段，导致读写与 UI 处处做兜底判断 | M1 |
| B-004 | `server/agent-api.mjs`（473 行）与 `server/agent-tasks.mjs`（615 行）职责过载 | 架构 · `server/agent-api.mjs`, `server/agent-tasks.mjs` | **P1** | 模型 | HTTP 路由、配对、引擎管理、绑定校验、后台轮询与 SQLite 持久化混杂，缺少清晰领域聚合 | M1 |
| B-005 | 服务端派发与前端刷新完全依赖多层定时轮询（1s / 3s / 5s / 10s / 15s） | 架构 · `server/agent-api.mjs:469`, `ui/library/*.jsx` | **P1** | 路线 | 无事件驱动唤醒机制，造成不必要的 SQLite 读竞争与状态感知延迟 | M3 |
| B-006 | `SqliteResourceRepository` 全局串行锁覆盖只读请求，且构造阶段全表扫描迁移 | 架构 · `server/repository.mjs`, `server/agent-tasks.mjs:133` | **P2** | 模型 | 读写共用单一 `#queue`；启动迁移逻辑散落在构造函数而非独立版本化 schema 初始化 | M1 |
| B-007 | 无扩展 Agent（Headless/Playwright）采集与提交链路门槛高，与扩展体验割裂 | 使用场景 · `bin/annotation-all.mjs`, `server/agent-prompt.mjs` | **P0** | 路线 | `review --run` 仅输出/转发 Prompt，未封装无扩展浏览器采集与一键提单工具，Agent 需手写注入与 JSON 拼接 | M3 |
| B-008 | 跨主机/Docker 部署下本机 `opencode pair` 受 `localRequest` 限制；扩展选项仅支持 IPv4 不支持主机名 | 使用场景 · `server/agent-api.mjs:42`, `ui/options.jsx:21` | **P1** | 路线 | 将「服务端同机 OpenCode」错误耦合到「浏览器请求来源 IP」，且主机校验排除了 `.local` 等局域网主机名 | M3 |
| B-009 | 非 React 页面（Vue/原生 HTML/Canvas/跨源 iframe）与 Portal/Modal 动态节点定位退化 | 使用场景 · `extension/capture/`, `docs/contracts/target-evidence-contract.md` | **P1** | 契约 | 仅有契约文档，缺少可插拔的运行时 `TargetAdapter` 与目标失效引导 | M4 |
| B-010 | 缺少可选的运行时 Console Error / Failed Network 证据采集 | 使用场景 · `extension/capture/` | **P2** | 路线 | 排障证据仅覆盖静态 DOM/样式/React，缺少运行时报错上下文 | M4 |
| B-011 | 治理文档多头并存且相互冲突（`tasks/plan.md`、`tasks/todo.md`、`docs/analysis/*` 混写临时机与 `genimages`） | 历史遗留 · `tasks/`, `docs/analysis/` | **P0** | 方法论 | 缺乏唯一治理工作台，历史过程文档未收口清理 | M1 |
| B-012 | `scripts/build-site.mjs` 硬编码旧版 ZIP SHA-256；`docs/deployment-docker.md` 写死 `192.168.10.9`、`49374`、`app_annotation-data` 且中英混杂 | 历史遗留 · `scripts/build-site.mjs:11`, `docs/deployment-docker.md` | **P0** | 契约 | 发版流程未自动化派生校验和；通用部署文档混入了单次测试环境参数 | M2 |
| B-013 | 工作区滞留 50+ 未提交改动，根目录混放本地 SQLite 文件，`package.json` 仍为 `private: true` | 历史遗留 · repo root, `package.json` | **P1** | 方法论 | 缺少阶段性 Git 检查点与清晰发版边界 | M1 / M2 |
| B-014 | 残留多处过渡兼容补丁（`#migrateRootHeaders`、`ALTER TABLE message_id`、`annotation.autoSubmit` 双消息发送） | 历史遗留 · `server/repository.mjs`, `server/agent-tasks.mjs`, `extension/background.js:117` | **P1** | 契约 | 演进中保留了向后兼容补丁，未在同一次变更中彻底收敛 | M1 |
| B-015 | 官网 `site/index.html` 与 `docs/docs-site/index.html` 仍停留在旧版产品叙事 | 历史遗留 · `site/`, `docs/docs-site/` | **P2** | 路线 | 代码演进后未同步刷新对外站点与文档站 | M4 |
| B-016 | 缺少零克隆分发闭环（无 npm 发布清单、无扩展 ZIP 打包脚本、无多文件版本号一致性校验） | 功能缺失 · `package.json`, `extension/manifest.json`, `opencode-plugin/package.json` | **P0** | 路线 | 仍假设用户 `git clone` + `npm run build`，成为外部采用最大阻力 | M2 |
| B-017 | 文档/UI 文案与真实契约不匹配（`README.md:141` 与 `page-api.d.ts` 冲突；`opencode.jsx:701` 漏列第 5 个插件工具 `annotation_upload_artifact`） | 设置/契约不匹配 · `README.md`, `ui/library/opencode.jsx` | **P1** | 契约 | 契约变更后未同步校验所有文档与界面文案 | M1 |
| B-018 | 服务端缺少存储生命周期管理（`receipts`/`agent_requests`/`submission_blobs` 只增不删，无备份/恢复/GC CLI） | 功能缺失 · `server/repository.mjs`, `bin/annotation-all.mjs` | **P1** | 模型 | 长期运行会导致 SQLite 持续膨胀，备份恢复仅停留在文档手工命令 | M3 |
| B-019 | 多条 `feedbackId` 仅支持整单验收/返工，缺少逐条验收状态与收件箱批量归档 | 功能缺失 · `server/agent-tasks.mjs`, `ui/library/delivery.jsx` | **P2** | 模型 | 验收粒度只建模到 Task 级，未建模到 Feedback Item 级 | M3 |
| B-020 | 扩展选项页 `ui/options.jsx` 为裸 HTML 表单，未接入设计系统，无连通性测试与同步状态可视化 | 交互不友好 · `ui/options.jsx` | **P1** | 路线 | 选项页被遗漏在设计系统改造之外，改主机/端口后无法即时验证 | M3 |
| B-021 | 控制中心 `ui/library/opencode.jsx`（716 行）配置心智偏重，工作目录需手工输入绝对路径 | 交互不友好 · `ui/library/opencode.jsx` | **P1** | 路线 | 未从 OpenCode 项目自动派生默认目录/子目录候选，表单与说明混杂 | M3 |
| B-022 | 控制中心使用阻塞式原生 `window.confirm` 与混合单行 `combinedStatus` 文本反馈 | 交互不友好 · `ui/library/index.jsx:254,281,331` | **P1** | 路线 | 缺少统一的非阻塞 Toast / 二次确认 Dialog 原语 | M3 |
| B-023 | 强耦合 OpenCode V2 私有内部 API、固定 ID 正则与 CLI stdout/flag 解析，无版本能力探测 | 外部依赖 · `server/opencode.mjs`, `server/agent-api.mjs:46`, `bin/annotation-all.mjs:263` | **P0** | 契约 | 直接把上游内部实现写死为硬约束，OpenCode 升级极易破坏闭环 | M2 |
| B-024 | `Dockerfile` 单阶段打入全部 devDependencies（Storybook/Playwright）；`package.json` 依赖外部 GitHub tarball `storyfeedback` | 外部依赖 · `Dockerfile`, `package.json:53` | **P1** | 路线 | 生产镜像臃肿且离线/受限网络构建脆弱 | M2 |
| B-025 | `package-lock.json` 混入私有镜像源 URL；扩展 `<all_urls>` 权限在 Chrome Web Store 审核面临高阻力 | 外部依赖 · `package-lock.json`, `extension/manifest.json` | **P1** | 路线 | 开发机镜像配置泄漏到锁文件；缺少面向商店审核的权限最小化评估与说明 | M2 / M4 |
