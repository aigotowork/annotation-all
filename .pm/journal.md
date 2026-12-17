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
