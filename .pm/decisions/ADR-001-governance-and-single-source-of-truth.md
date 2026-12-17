# ADR-001：统一产品治理工作台（`.pm/`）与单一真相源收口

- **日期**：2026-12-18
- **状态**：Accepted
- **关联问题**：B-011, B-013

## 背景

当前仓库同时存在 `tasks/plan.md`、`tasks/todo.md`、`docs/analysis/01~09`、`spec/*.md` 与 `PRODUCT.md`，多份文档对任务进度、部署环境与产品阶段描述不一致，且 `tasks/` 中混入了特定测试机器（`192.168.10.9`）和外部目标项目（`genimages`）的过程记录。多 Agent 协作时无法判断哪份文件是权威状态源，也缺乏统一的工程原则与批量执行约束。

## 决策

1. **建立 `.pm/` 作为唯一产品治理工作台**（参考 `~/longcode/hisaas/.pm/`）：
   - `charter.md`：产品目标、用户画像、价值锚点、信息归属表；
   - `methodology.md`：主控与子 Agent 共同遵守的工程理念（领域驱动、面向契约、根因论、最佳实践、最终态洁净、批量操作强约束）与验收红线；
   - `roadmap.md` + `milestones/M{n}.md` + `tasks.md` + `backlog.md` + `decisions/` + `experiments/` + `journal.md`。
2. **更新根目录 `AGENTS.md`**：将 `.pm/methodology.md` 与 `.pm/charter.md` 设为所有协作 Agent 的必读入口，要求每轮迭代遵循统一工作循环并回写 `.pm/`。
3. **清理与分层**：
   - `spec/` 保留作为模块级技术规格参考；
   - `design.md`、`server/design.md`、`docs/contracts/` 保留作为架构与契约文档；
   - 历史过程文件 `tasks/plan.md`、`tasks/todo.md` 在 M1 检查点清理，不再作为状态源。

## 后果

- **正面**：所有 Agent 拥有一致的工程原则、批量执行纪律与唯一状态源，彻底消除多头计划漂移。
- **约束**：每次迭代必须同步维护 `.pm/tasks.md`、`.pm/backlog.md` 与 `.pm/journal.md`，无真实证据不得标记 `done`。
