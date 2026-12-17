# Annotation All `.pm/` 产品工作台

> `.pm/` 是 Annotation All 产品治理的唯一可信状态源。所有产品目标、原则规范、里程碑、任务状态、问题池、架构决策与实验证据均只在此维护。

| 文件 | 作用 |
| --- | --- |
| [charter.md](charter.md) | 产品章程：定位、用户画像、价值链路、锚点、工程原则与信息归属表 |
| [methodology.md](methodology.md) | 主控与子 Agent 统一工作方法论（核心理念、批量执行强约束、验收红线） |
| [roadmap.md](roadmap.md) | 整体路线图、北极星指标与 Milestone 序列（M0 ~ M4） |
| [milestones/](milestones/) | 各 Milestone 目标、关联锚点、范围与退出标准 |
| [tasks.md](tasks.md) | 任务板（唯一任务状态源，done 必须附可复现证据） |
| [backlog.md](backlog.md) | 问题池（全部按严重度与根因层级登记，不留口头问题） |
| [decisions/](decisions/) | 架构决策记录（ADR） |
| [experiments/](experiments/) | 用户走查、异构项目接入与 Agent 盲测实验记录 |
| [journal.md](journal.md) | 迭代日志与系统性复盘 |

## 当前快照（2026-12-18 · 收敛检查点）

- **里程碑进度**：M0、M2、M3、M4 均已完成；M1 剩余 `extension/annotator.js` 进一步细拆（B-001 partial）与 `SqliteResourceRepository` 只读连接池（B-006 P2）作为后续结构优化项。
- **全量工程门禁（8/8 全绿）**：
  - `npm run check:versions`（v0.2.0 三端一致）
  - `npm run build` + `npm run package:extension`（617,245 B + SHA-256）+ `npm run build:site`
  - `npm pack` 干净隔离目录启动 + `doctor` + `submit` + 外部 Agent 闭环 + `backup`/`gc` 全通
  - `npm test`：**44/44 pass**
  - `npm run storybook:typecheck`：0 errors
  - `npm run storybook:test`：**23 files, 130/130 pass**（含 a11y）
  - `npm run test:browser`：**10/10 pass**（含严格 CSP Monorepo、非 React Canvas/iframe 与运行时 404 采集）
- **问题池概况**：25 项中 **23 项已关闭**，剩余 2 项（B-001 partial、`annotator.js` 已从 2216 行降至 1939 行、`image-editor.js` 从 1136 行降至 736 行；B-006 P2），见 [backlog.md](backlog.md)。
- **决策与实验**：[ADR-001](decisions/ADR-001-governance-and-single-source-of-truth.md)、[ADR-002](decisions/ADR-002-runtime-zero-deps-and-distribution.md)、[异构项目与干净分发实测报告](experiments/2026-12-18-heterogeneous-and-clean-dist.md)。
