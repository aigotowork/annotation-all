# Annotation All 产品路线图（Roadmap）

## 北极星指标

1. **陌生开发者首条闭环耗时**：从零安装到完成「标注 → Agent 修复 → After 截图验收」 **≤ 5 分钟**（目标 ≤ 3 分钟）。
2. **双通道闭环可靠性**：OpenCode 自动派发与外部 Agent 任务包回写成功率 **100%**，After 截图回传率 **≥ 90%**，零状态卡死。
3. **工程洁净度**：零历史双轨兼容代码、零硬编码内网 IP/校验和、全量工程门禁（`build` / `test` / `storybook:typecheck` / `storybook:test` / `test:browser` / `doctor`）**100% 全绿**。

## 里程碑序列

| Milestone | 名称 | 核心目标 | 关联锚点 | 状态 |
| --- | --- | --- | --- | --- |
| [M0](milestones/M0.md) | 治理工作台与全面审视基线 | 建立 `.pm/` 唯一治理体系，完成 6 维度现状盘点与根因建池，统一 `AGENTS.md` 行为约定 | A5 | **completed** |
| [M1](milestones/M1.md) | 架构收口与历史遗留清零 | 单一 `engines[]`、共享 `fiber-core`/`dom-capture`/`overlay-dom`/`image-editor-style`、服务端聚合拆分、清零过渡补丁与旧 `tasks/`（剩余 `annotator.js` 深度拆分持续演进） | A1, A5 | **in_progress** |
| [M2](milestones/M2.md) | 外部依赖隔离与零摩擦分发 | `OpenCodeClient.probe()`、两阶段零依赖 Docker、单一版本源 + ZIP 打包、`npm pack` 干净环境闭环、锁文件公共源标准化、ADR-002 | A2, A5 | **completed** |
| [M3](milestones/M3.md) | 交互打磨与核心场景补齐 | 选项页连通测试/主机名、控制中心 `DialogShell`、`integration-guide.jsx` 拆分、无扩展 `submit` CLI、`backup`/`gc`、逐条 `resolve_item` 验收、事件唤醒与降频轮询 | A1–A4 | **completed** |
| [M4](milestones/M4.md) | 异构项目实战、官网对齐与收敛发布 | 运行时 `TargetAdapter` + `RuntimeEvidenceCollector`、4 类异构与干净分发实测报告、官网 `site/` V2 对齐、Chrome Web Store 权限审核说明、8 项全量门禁全绿 | A1–A5 | **completed** |

## 调整记录

- **2026-12-18（Round 0）**：首轮全面审视完成，确立 M0 → M4 路线并统一收口至 `.pm/`。
- **2026-12-18（Round 1–5）**：修复方法论「批次间停顿」缺陷，连续推进 5 轮批量迭代，关闭 23/25 项 Backlog，完成 M0/M2/M3/M4 与全量 8 项工程门禁验证。
