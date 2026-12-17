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

## 当前快照（2026-12-18）

- **里程碑进度**：M0 完成；M1–M4 核心收口已落地 3 轮（25 项 Backlog 已关闭 **18 项**，含 4/5 项 P0），当前剩余 7 项（P0 1 项为 `annotator.js`/`image-editor.js` 剩余模块拆分）。
- **最新全量验证（全绿）**：`npm run check:versions`、`npm run build`、`npm test`（44/44）、`npm run storybook:typecheck`、`npm run test:browser`（9/9）。
- **问题池概况**：25 项中 **18 项已关闭**，剩余 7 项（P0 1 项：B-001 剩余拆分；P1 4 项；P2 2 项），见 [backlog.md](backlog.md)。
- **决策入口**：[ADR-001 统一产品治理工作台与单一真相源收口](decisions/ADR-001-governance-and-single-source-of-truth.md)。
