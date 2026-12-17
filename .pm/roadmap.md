# Annotation All 产品路线图（Roadmap）

## 北极星指标

1. **陌生开发者首条闭环耗时**：从零安装到完成「标注 → Agent 修复 → After 截图验收」 **≤ 5 分钟**（目标 ≤ 3 分钟）。
2. **双通道闭环可靠性**：OpenCode 自动派发与外部 Agent 任务包回写成功率 **100%**，After 截图回传率 **≥ 90%**，零状态卡死。
3. **工程洁净度**：零历史双轨兼容代码、零硬编码内网 IP/校验和、全量工程门禁（`build` / `test` / `storybook:typecheck` / `storybook:test` / `test:browser` / `doctor`）**100% 全绿**。

## 里程碑序列

| Milestone | 名称 | 核心目标 | 关联锚点 | 状态 |
| --- | --- | --- | --- | --- |
| [M0](milestones/M0.md) | 治理工作台与全面审视基线 | 建立 `.pm/` 唯一治理体系，完成 6 维度现状盘点与根因建池，统一 `AGENTS.md` 行为约定 | A5 | **completed** |
| [M1](milestones/M1.md) | 架构收口与历史遗留清零 | 单一 `engines[]` 模型、共享 React 采集核心、服务端聚合拆分、清理过渡补丁与旧治理文件（已完成）；剩余 `annotator.js`/`image-editor.js` 拆分 | A1, A5 | **in_progress** |
| [M2](milestones/M2.md) | 外部依赖隔离与零摩擦分发 | OpenCode `probe()` 版本探测、多阶段零依赖 Docker、统一版本源与扩展 ZIP 打包、npm CLI 清单就绪（已完成）；剩余锁文件与外部 tarball 清理 | A2, A5 | **in_progress** |
| [M3](milestones/M3.md) | 交互打磨与核心场景补齐 | 选项页连通测试/主机名、控制中心 `DialogShell` 去 `window.confirm`、CLI `backup`/`gc`、事件唤醒派发（已完成）；剩余无扩展采集 CLI 一体化、`opencode.jsx` 拆分与目录候选、逐条验收 | A2, A3, A4 | **in_progress** |
| [M4](milestones/M4.md) | 异构项目实战、官网对齐与收敛发布 | 官网 `site/` V2 叙事已对齐；剩余运行时 `TargetAdapter`、可选 Console/Network 证据、4 类异构项目 + 盲测实验与连续两轮收敛审视 | A1–A5 | **in_progress** |

## 调整记录

- **2026-12-18（Round 0）**：首轮全面审视完成，确立 M0 → M4 五阶段收口路线，统一收口至 `.pm/`。
- **2026-12-18（Round 1）**：优先批量打通高频阻断与分发/契约断层（服务端拆分、单一 `engines[]`、共享 `fiber-core.js`、多阶段 Docker、发版打包、CLI `backup`/`gc`、去 `window.confirm`、官网对齐），全量单测 42/42 与浏览器测试 9/9 通过。
