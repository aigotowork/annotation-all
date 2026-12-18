# Annotation All 任务板（Tasks）

> 唯一任务状态源。状态仅允许 `todo` / `in_progress` / `done` / `blocked`。标记 `done` 必须附可复现命令与真实输出证据。

## M0 · 治理工作台与全面审视基线

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-001 | 完成全仓 6 维度深度审视并登记问题池 | A5 | done | 覆盖架构、场景、遗留、功能/设置、交互、外部依赖 6 维度，全部落入 `.pm/backlog.md` 且带根因层级 | `npm test` 41/41 通过；`npm run storybook:typecheck` 通过 | 登记 B-001 ~ B-025 共 25 项 |
| T-002 | 建立 `.pm/` 治理工作台并同步 `AGENTS.md` | A5 | done | `.pm/` 完整落地，`AGENTS.md` 指向 `.pm/` | `.pm/` 全套落盘并提交检查点 `82ba732` | 所有 Agent 具备统一行为约定与状态源 |

## M1 · 架构收口与历史遗留清零

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-101 | 清理工作区 Git 检查点并收口旧治理文件（B-011, B-013） | A5 | done | 完成检查点提交；删除 `tasks/plan.md`、`tasks/todo.md` 与根目录遗留 SQLite | commit `82ba732`；`rm -rf tasks` 与 SQLite 清理完成 | 治理唯一归口 `.pm/` |
| T-102 | 收口 OpenCode 配置为单一 `engines[]` 模型并清理过渡迁移补丁（B-003, B-014） | A1, A5 | done | 移除顶层 `url`/`token` 双轨、`#migrateRootHeaders`、`ALTER TABLE` 与 `annotation.autoSubmit` 双消息 | `npm test` 42/42、`npm run test:browser` 9/9 通过 | 配置契约与消息通道单一无双轨 |
| T-103 | 统一 React/DOM 采集核心并对齐文档与契约文案（B-002, B-017） | A1, A3 | done | 抽离 `extension/capture/fiber-core.js` 供扩展与 `inspect.js` 共享；修复 `README.md`、`server/design.md`、`opencode.jsx` 偏差 | `npm test` 42/42、`npm run test:browser` 9/9 通过 | 消除两份 Fiber 采集漂移与文档不一致 |
| T-104 | 拆分 `server/agent-api.mjs` 与 `server/agent-tasks.mjs` 领域聚合边界（B-004, B-005） | A5 | done | 抽离 `server/opencode-registry.mjs` 与事件唤醒 `server/task-dispatcher.mjs` | `npm test` 42/42、`npm run test:browser` 9/9 通过 | 路由、注册表、任务存储与异步派发解耦 |
| T-105 | 拆分 `extension/annotator.js` 与 `extension/image-editor.js` 领域控制器（B-001, B-006） | A5 | done | 抽离 `capture/dom-capture.js`、`overlay-dom.js`、`overlay-views.js`、`image-editor-style.js`、`image-editor-canvas.js`；`SqliteResourceRepository` 落地 WAL 独立只读连接（B-006） | `annotator.js` 2216→1606 行、`image-editor.js` 1136→634 行；`tests/repository-wal.test.mjs` 通过；`npm test` 45/45、`storybook:test` 130/130、`test:browser` 10/10 全绿 | M1 全部收口，Phase 1 25/25 Backlog 清零 |

## M2 · 外部依赖隔离与零摩擦分发

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-201 | 隔离 OpenCode V2 协议版本探测与错误边界（B-023） | A3, A5 | done | `OpenCodeClient.probe()` 校验主版本并返回 `protocol`/`capabilities`，低版本抛 `OPENCODE_UNSUPPORTED_VERSION` | `tests/opencode-plugin.test.mjs` 新增 probe 断言通过（42/42） | 协议握手显式化 |
| T-202 | 重构多阶段精简 Dockerfile 与去硬编码部署文档（B-012, B-024） | A2, A5 | done | 多阶段零 `node_modules` 生产镜像 + HEALTHCHECK；`docs/deployment-docker.md` 去除 `192.168.10.9`/`49374`/`app_annotation-data` | `Dockerfile` 与 `docs/deployment-docker.md` 重写完成 | 生产部署无开发依赖与临时机耦合 |
| T-203 | 建立单一版本源、扩展打包脚本与 npm CLI 分发清单（B-012, B-016） | A2, A5 | done | `scripts/package-extension.mjs` 校验三端版本并产出 ZIP + SHA-256；`build-site.mjs` 动态校验；`package.json` 就绪 `npm pack` | `check:versions`、`package:extension`、`build:site`、`npm pack --dry-run`（603.7 kB）全绿 | 零克隆分发基础打通 |
| T-204 | 清理 `package-lock.json` 私有源与外部依赖边界（B-024, B-025） | A5 | done | 418 处 `mirrors.tencent.com` 替换为 `registry.npmjs.org`；写入 ADR-002 隔离 `storyfeedback` 开发态边界；补齐 `docs/chrome-web-store-review.md`；`npm pack` 干净环境实测通过 | `grep mirrors.tencent.com package-lock.json` 0 命中；`verify-clean-dist.mjs` 全通 | 锁文件洁净、运行时零外部依赖 |

## M3 · 交互打磨与核心场景补齐

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-301 | 增强扩展选项页与服务端主机名支持并去除 `window.confirm`（B-008, B-020, B-022） | A2, A4 | done | 选项页支持 `localhost`/`*.local`/IPv4、一键「测试连接」与内联二次确认；控制中心用 `DialogShell` 替换全部 `window.confirm`；服务端放行合法本机主机名 | `npm run build`、`npm test` 42/42、`npm run test:browser` 9/9 通过 | 消除阻塞原生弹窗与裸配置盲填 |
| T-302 | 拆分 `ui/library/opencode.jsx`、允许目录留空默认项目根并修复跨机配对限制（B-008, B-021） | A2, A4 | done | 拆出 `ui/library/integration-guide.jsx`；绑定表单工作目录留空默认使用项目根目录；`localPairLink` 允许可信局域网调用 | `npm run build`、`npm test` 42/42、`npm run storybook:typecheck`、`npm run test:browser` 9/9 通过 | 路由与接入指南解耦，局域网配对与目录配置减负 |
| T-303 | 无扩展采集与提单 CLI 一体化（B-007） | A2, A3 | done | 新增 `annotation-all submit`（支持 `--file` 或 `--target/--comment/--selector/--screenshot/--app-id` 自动编码 base64 提交入控制中心） | `tests/opencode-plugin.test.mjs` 新增 CLI `submit` 端到端测试通过（42/42） | 抹平无扩展 Headless Agent 提单门槛 |
| T-304 | 补齐存储运维 CLI `backup`/`gc` 与逐条 `feedbackId` 验收（B-018, B-019） | A1, A4 | done | `annotation-all backup` / `gc` 与 `resolve_item` / `reopen_item` 契约、SQLite 表、控制中心 UI 均已落地 | `tests/opencode-plugin.test.mjs` backup/gc/resolve_item 测试通过（44/44）、`npm run test:browser` 9/9 通过 | 运维与逐条验收闭环完成 |

## M4 · 异构项目实战、官网对齐与收敛发布

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-401 | 补齐可插拔 `TargetAdapter` 与可选 Console/Network 证据采集（B-009, B-010） | A1, A3 | done | 落地 `extension/capture/target-adapters.js`（`TargetAdapterRegistry`、`CanvasSceneAdapter`、`CrossOriginFrameAdapter`、`RuntimeEvidenceCollector`），接入扩展与 `inspect.js` | `tests/target-adapters.test.mjs` 新增 2 项单测通过（44/44）、`npm run test:browser` 9/9 通过 | 非 React / Canvas / 跨源 iframe 边界提示与运行时错误采集就位 |
| T-402 | 执行 4 类异构项目接入实验与干净分发盲测 | A1–A4 | done | 复杂 SPA、严格 CSP Monorepo、无 OpenCode 外部 Agent + 干净 `npm pack`、非 React Canvas/iframe 全部实测通过并沉淀永久回归测试 | `tests/browser/heterogeneous-intake.test.mjs`、`verify-clean-dist.mjs`、`.pm/experiments/2026-12-18-heterogeneous-and-clean-dist.md` | 暴露并修复严格 CSP 下 `inspect.js` 注入指引 |
| T-403 | 刷新官网 `site/` 叙事、商店权限材料与全量工程门禁收口（B-015, B-025） | A2, A4, A5 | done | `site/` 旧叙事 0 残留；`docs/chrome-web-store-review.md` 就位；8 项工程门禁全绿 | `test` 45/45、`storybook:test` 130/130、`test:browser` 10/10、`build:site` 通过 | 对外叙事与发布门禁 100% 对齐 |

## M5 · 实时双向状态与极致验收体验（Phase 2）

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-501 | 服务端 SSE 事件流 `/api/v1/events` 与控制中心实时失效订阅 | A1, A4 | done | 新增 `server/event-bus.mjs`、`GET /api/v1/events` 与控制中心 `EventSource` 订阅，移除 Web 控制中心定时轮询 | `tests/server-events.test.mjs` 通过（46/46）、`test:browser` 10/10（24.3s） | 毫秒级实时刷新且优雅停服 |
| T-502 | 控制中心 Before/After 滑块对比器与逐条 `feedbackId` 证据绑定 | A4 | done | 新增 `ui/library/before-after.jsx` 支持滑块/并排/网格三种对比视图并接入 `DeliveryPanel` | `npm run build`、`storybook:typecheck`、`storybook:test` 130/130 通过 | 视觉验收直观对比 |
| T-503 | 收件箱多维筛选（应用/状态/关键词）与批量归档 | A4 | done | 收件箱支持应用/状态/关键词筛选与「清理已解决」批量删除（`DialogShell` 二次确认） | `storybook:typecheck`、`test:browser` 10/10 通过 | 高频多项目收件箱治理就位 |

## M6 · 多框架采集生态与跨 Agent 零摩擦接入（Phase 2）

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-601 | 补齐 Vue 3 / Web Component `TargetAdapter` 组件树与源码定位 | A1, A3 | done | `VueComponentAdapter` 与 `WebComponentAdapter` 接入 `TargetAdapterRegistry` 并覆盖单测 | `tests/target-adapters.test.mjs` 通过（47/47） | 非 React 技术栈同样获得组件层级与源码定位 |
| T-602 | 外部 Coding Agent 统一 CLI（`pull`/`progress`/`artifact`/`report`） | A2, A3 | done | `bin/annotation-all.mjs` 落地 4 个闭环子命令并同步 `resolver/SKILL.md` | `tests/cli-agent-loop.test.mjs` 端到端闭环通过 | Claude Code / Cursor / Codex 零样板接单回写 |
| T-603 | 扩展页内验收态叠加层与页内复验 API（In-Page Verification） | A4 | done | `window.annotation.session.delivery()` 与 `decide()` 落地并同步 `page-api.d.ts` | `npm run build`、`test:browser` 10/10 通过 | 原网页内可直接复验与验收/返工 |

## M7 · 架构自守护与自动化发布流水线（Phase 2）

| ID | 标题 | 关联锚点 | 状态 | 验收标准 | 证据 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| T-701 | 架构适配度门禁脚本（契约同步/零私源/零硬编码 IP/单文件体积阈值） | A5 | done | `npm run check:arch` 落地并清零 `site/` 残留 `mcp` 标识符 | `npm run check:arch` 0 regressions 通过 | 架构退化自动化拦截 |
| T-702 | GitHub Actions 全量 CI 与 Tag 自动发版（npm + 扩展 ZIP + Docker + 官网） | A2, A5 | done | 新增 `.github/workflows/ci.yml` 与 `release.yml` 覆盖全量门禁与 tag 发版 | CI/Release YAML 落盘并对齐本地 9 项门禁命令 | 零手工发版流水线就位 |
| T-703 | 控制中心效能可观测面板（SQLite/Blob 健康、修复耗时、首轮通过率） | A1, A4 | done | `stats()` 新增首轮通过率、平均修复耗时与存储健康统计并在控制中心展示 | `npm run build`、`test` 47/47、`storybook:test` 130/130 通过 | 闭环指标可观测 |
