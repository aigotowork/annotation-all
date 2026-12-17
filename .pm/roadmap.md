# Annotation All 产品路线图（Roadmap）

## 北极星指标

1. **陌生开发者首条闭环耗时**：从零安装到完成「标注 → Agent 修复 → After 截图验收」 **≤ 5 分钟**（目标 ≤ 3 分钟）。
2. **双通道闭环可靠性**：OpenCode 自动派发与外部 Agent 任务包回写成功率 **100%**，After 截图回传率 **≥ 90%**，零状态卡死。
3. **工程洁净度**：零历史双轨兼容代码、零硬编码内网 IP/校验和、全量工程门禁（`build` / `test` / `storybook:typecheck` / `storybook:test` / `test:browser` / `doctor`）**100% 全绿**。

## 里程碑序列

| Milestone | 名称 | 核心目标 | 关联锚点 | 状态 |
| --- | --- | --- | --- | --- |
| [M0](milestones/M0.md) | 治理工作台与全面审视基线 | 建立 `.pm/` 唯一治理体系，完成 6 维度现状盘点与根因建池，统一 `AGENTS.md` 行为约定 | A5 | **completed** |
| [M1](milestones/M1.md) | 架构收口与历史遗留清零 | 消除双轨 OpenCode 配置、统一 React 采集源、拆分 `annotator.js`/`agent-api.mjs` 边界、清理迁移补丁与旧治理文档、整理 Git 基线 | A1, A5 | **planned** |
| [M2](milestones/M2.md) | 外部依赖隔离与零摩擦分发 | OpenCode 协议适配与健康探测、多阶段精简 Docker、统一版本源与扩展打包脚本、npm CLI 可分发化、移除硬编码 IP/校验和与脆弱外部 tarball | A2, A5 | **planned** |
| [M3](milestones/M3.md) | 交互打磨与核心场景补齐 | 扩展设置页接入设计系统并支持主机名与连通测试、控制中心去 `window.confirm` 与配对/目录选择减负、无扩展采集 CLI 一体化、逐条反馈验收与存储 GC/备份 | A2, A3, A4 | **planned** |
| [M4](milestones/M4.md) | 异构项目实战、官网对齐与收敛发布 | 4 类异构项目接入实验（复杂 SPA / Monorepo / 外部 Agent / 非 React）、用户走查 + 盲测实验、官网与文档站叙事对齐、连续两轮审视零新系统性问题 | A1–A5 | **planned** |

## 调整记录

- **2026-12-18**：首轮全面审视完成，确立 M0 → M4 五阶段收口路线，将原本分散在 `tasks/plan.md`、`tasks/todo.md`、`docs/analysis/09-*.md` 的碎片计划统一收口至 `.pm/`。
