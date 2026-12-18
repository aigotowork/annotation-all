# Annotation All `.pm/` 产品工作台

> `.pm/` 是 Annotation All 产品治理的唯一可信状态源。所有产品目标、原则规范、里程碑、任务状态、问题池、架构决策与实验证据均只在此维护。

| 文件 | 作用 |
| --- | --- |
| [charter.md](charter.md) | 产品章程：定位、用户画像、价值链路、锚点、工程原则与信息归属表 |
| [methodology.md](methodology.md) | 主控与子 Agent 统一工作方法论（核心理念、批量执行强约束、验收红线） |
| [roadmap.md](roadmap.md) | 整体路线图（Phase 1 M0–M4 与 Phase 2 M5–M7 全部完成） |
| [milestones/](milestones/) | 各 Milestone 目标、关联锚点、范围与退出标准 |
| [tasks.md](tasks.md) | 任务板（唯一任务状态源，done 必须附可复现证据） |
| [backlog.md](backlog.md) | 问题池（25/25 全部清零，0 未决缺陷） |
| [decisions/](decisions/) | 架构决策记录（ADR） |
| [experiments/](experiments/) | 用户走查、异构项目接入与 Agent 盲测实验记录 |
| [journal.md](journal.md) | 迭代日志与系统性复盘 |

## 当前快照（2026-12-18 · Phase 1 & Phase 2 全部收敛）

- **里程碑进度**：**M0–M7 全部完成**（25/25 Backlog 清零，0 遗留任务）。
- **全量工程门禁（9/9 全绿）**：
  - `npm run check:arch`：0 regressions（版本/锁文件/零私源/零硬编码 IP/零旧叙事/模块体积上限/契约齐全）
  - `npm run check:versions`：v0.2.0 三端一致
  - `npm run build` + `npm run package:extension`（623,215 B + SHA-256）+ `npm run build:site`
  - `npm test`：**47/47 pass**（含 WAL 读写分离、SSE 事件流、Vue/WC 适配器、外部 Agent CLI 闭环）
  - `npm run storybook:typecheck`：0 errors
  - `npm run storybook:test`：**23 files, 130/130 pass**（含 a11y）
  - `npm run test:browser`：**10/10 pass**（25.5s）
