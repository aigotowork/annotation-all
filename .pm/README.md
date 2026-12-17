# Annotation All `.pm/` 产品工作台

> `.pm/` 是 Annotation All 产品治理的唯一可信状态源。所有产品目标、原则规范、里程碑、任务状态、问题池、架构决策与实验证据均只在此维护，不再在 `tasks/` 或 `docs/analysis/` 维护第二套并行状态。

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

- **所处阶段**：已完成工程与协议级闭环（Chrome MV3 扩展 + Node 24/SQLite 控制中心 + OpenCode V2 路由派发 + 自托管 Agent 指南 + Before/After 验收），现启动系统化产品收口与架构治理（M0 治理基线建立完成，准备进入 M1 架构收口与遗留清零）。
- **基线验证**：`npm test` 41/41 通过；`npm run storybook:typecheck` 通过；当前工作区存在大量未提交的前序迭代改动，进入代码改造前须先做好 git 检查点。
- **问题池概况**：首轮全面审视登记 **25 项**问题（P0 5 项、P1 15 项、P2 5 项），覆盖架构、使用场景、历史遗留、功能/设置匹配、交互体验与外部依赖 6 大维度，见 [backlog.md](backlog.md)。
- **首要决策**：[ADR-001 统一产品治理工作台与单一真相源收口](decisions/ADR-001-governance-and-single-source-of-truth.md)。
