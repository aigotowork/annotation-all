# Annotation All 任务板（Tasks）

> 唯一任务状态源。状态仅允许 `todo` / `in_progress` / `done` / `blocked`。标记 `done` 必须附可复现命令与真实输出证据。

## M0 · 治理工作台与全面审视基线

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-001 | 完成全仓 6 维度深度审视并登记问题池 | A5 | done | 覆盖架构、场景、遗留、功能/设置、交互、外部依赖 6 维度，全部落入 `.pm/backlog.md` 且带根因层级 | `npm test` 41/41 通过；`npm run storybook:typecheck` 通过；全仓关键源码与配置实读完成 | 登记 B-001 ~ B-025 共 25 项（P0:5 / P1:15 / P2:5） |
| T-002 | 建立 `.pm/` 治理工作台并同步 `AGENTS.md` | A5 | done | `.pm/` 完整落地（README/methodology/charter/roadmap/backlog/tasks/journal/milestones/decisions），`AGENTS.md` 指向 `.pm/` | 本批次文件已写入并校验 | 后续所有 Agent 具备统一行为约定与状态源 |

## M1 · 架构收口与历史遗留清零（下一阶段）

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-101 | 清理工作区 Git 检查点并收口旧治理文件（B-011, B-013） | A5 | todo | 核对并提交现有有效改动检查点；移除过时 `tasks/` 重复跟踪并统一归口 `.pm/`；移出仓库根目录 SQLite 运行文件 | — | — |
| T-102 | 收口 OpenCode 配置为单一 `engines[]` 模型并清理过渡迁移补丁（B-003, B-006, B-014） | A1, A5 | todo | 移除顶层 `url`/`token` 双轨读写、`#migrateRootHeaders`、`ALTER TABLE` 与 `annotation.autoSubmit` 双消息；集中 schema 初始化；测试全绿 | — | — |
| T-103 | 统一 React/DOM 采集核心并对齐文档与契约文案（B-002, B-017） | A1, A3 | todo | `react-inspection.js` 与 `agent-inspect.js` 共享同一采集核心；修复 `README.md` 与 `opencode.jsx` 契约文案偏差 | — | — |
| T-104 | 拆分 `server/agent-api.mjs` 与 `server/agent-tasks.mjs` 领域聚合边界（B-004） | A5 | todo | 拆分为独立 `OpenCodeRegistry`、`FeedbackTaskStore`、`TaskDispatcher`、`AgentHttpRouter`，单文件职责单一且测试全绿 | — | — |
| T-105 | 拆分 `extension/annotator.js` 与 `extension/image-editor.js` 领域控制器（B-001） | A5 | todo | 将 2216 行与 1136 行单体拆为清晰的模块化控制器，经 `build.mjs` 打包且 `npm run test:browser` 全绿 | — | — |

## M2 · 外部依赖隔离与零摩擦分发

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-201 | 隔离 OpenCode V2 协议适配层与能力探测（B-023） | A3, A5 | todo | 抽离 `OpenCodeAdapter` 契约与版本/端点探测，消除脆弱 stdout 正则假设，提供明确降级错误与契约测试 | — | — |
| T-202 | 重构多阶段精简 Dockerfile 与去硬编码部署文档（B-012, B-024） | A2, A5 | todo | 生产镜像不含 devDependencies；`docs/deployment-docker.md` 去除 `192.168.10.9`/`49374`/`app_annotation-data` 硬编码并统一中文 | — | — |
| T-203 | 建立单一版本源、扩展打包脚本、npm CLI 分发包与锁文件洁净（B-012, B-016, B-024, B-025） | A2, A5 | todo | 新增 `package:extension` 自动生成 ZIP + SHA-256；`build-site.mjs` 动态读取校验和；`package.json` 支持 `npx annotation-all`；清理锁文件私有源与外部 tarball 风险 | — | — |

## M3 · 交互打磨与核心场景补齐

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-301 | 重构扩展选项页 `ui/options.jsx` 接入设计系统并支持主机名与连通测试（B-008, B-020） | A2, A4 | todo | 支持局域网主机名/IPv4、一键测试连通性、展示同步状态与非阻塞确认，补齐 Storybook 与 a11y 检查 | — | — |
| T-302 | 优化控制中心配对/目录选择体验、去 `window.confirm` 与跨机配对修复（B-008, B-021, B-022） | A2, A4 | todo | 拆分 `opencode.jsx`、提供项目目录自动建议、接入统一确认弹窗与状态提示、修复 Docker/局域网本机配对限制 | — | — |
| T-303 | 无扩展采集 CLI 一体化与事件驱动状态刷新（B-005, B-007） | A2, A3 | todo | 封装无扩展页面采集/提单能力；服务端按需唤醒派发并减少无效轮询 | — | — |
| T-304 | 补齐存储备份/恢复/GC CLI 与逐条 `feedbackId` 验收（B-018, B-019） | A1, A4 | todo | 新增 `annotation-all backup/restore/gc` 命令；支持逐条反馈验收状态流转与验证测试 | — | — |

## M4 · 异构项目实战、官网对齐与收敛发布

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-401 | 补齐可插拔 `TargetAdapter` 与可选 Console/Network 证据采集（B-009, B-010） | A1, A3 | todo | 非 React 页面与动态 Portal 有明确降级与定位提示；支持开关采集运行时错误证据 | — | — |
| T-402 | 执行 4 类异构项目接入实验与陌生 Agent 盲测 | A1–A4 | todo | 复杂 SPA、Monorepo、外部 Agent、非 React 4 类实验记录落盘 `.pm/experiments/`，问题归入 backlog 并清零 | — | — |
| T-403 | 刷新官网 `site/`、文档站与商店审核材料，完成连续两轮收敛审视（B-015, B-025） | A2, A4, A5 | todo | 官网/文档站与 V2 能力 100% 一致；全量工程门禁绿；连续两轮审视无新系统性问题 | — | — |
