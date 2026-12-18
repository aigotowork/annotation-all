# Annotation All 产品路线图（Roadmap）

## 北极星指标

1. **陌生开发者首条闭环耗时**：从零安装到完成「标注 → Agent 修复 → After 截图验收」 **≤ 3 分钟**。
2. **双通道闭环可靠性**：OpenCode 自动派发与外部 Agent 任务包回写成功率 **100%**，After 截图回传率 **≥ 90%**，零状态卡死。
3. **高频迭代与维护效率**：零轮询实时推送、零手工发版、架构适配度门禁 100% 自动化守护，全量工程门禁 **100% 全绿**。

## Phase 1 · 基础收敛与工程洁净（已完成 · Backlog 25/25 清零）

| Milestone | 名称 | 核心成果 | 关联锚点 | 状态 |
| --- | --- | --- | --- | --- |
| [M0](milestones/M0.md) | 治理工作台与全面审视基线 | 建立 `.pm/` 唯一治理体系，完成 6 维度现状盘点与根因建池 | A5 | **completed** |
| [M1](milestones/M1.md) | 架构收口与历史遗留清零 | 单一 `engines[]`、共享 `fiber-core`/`dom-capture`/`overlay-dom`/`overlay-views`/`image-editor-*`、WAL 读写分离、清零过渡补丁与旧 `tasks/` | A1, A5 | **completed** |
| [M2](milestones/M2.md) | 外部依赖隔离与零摩擦分发 | `OpenCodeClient.probe()`、两阶段零依赖 Docker、单一版本源 + ZIP、`npm pack` 干净环境闭环、锁文件公共源标准化、ADR-002 | A2, A5 | **completed** |
| [M3](milestones/M3.md) | 交互打磨与核心场景补齐 | 选项页连通测试/主机名、`DialogShell`、`integration-guide.jsx`、`submit`/`backup`/`gc` CLI、逐条 `resolve_item` 验收 | A1–A4 | **completed** |
| [M4](milestones/M4.md) | 异构项目实战、官网对齐与收敛发布 | 运行时 `TargetAdapter` + `RuntimeEvidenceCollector`、4 类异构实测、严格 CSP 指南回写、官网 V2 对齐、商店权限说明 | A1–A5 | **completed** |

## Phase 2 · 极致迭代效率与全栈生态跃迁（已完成 · M5–M7 全部收口）

| Milestone | 名称 | 本质跃迁 | 关联锚点 | 状态 |
| --- | --- | --- | --- | --- |
| [M5](milestones/M5.md) | 实时双向状态与极致验收体验 | SSE 实时事件流消灭轮询 + Before/After 滑块对比器 + 多项目收件箱筛选与批量治理 | A1, A4 | **completed** |
| [M6](milestones/M6.md) | 多框架采集生态与跨 Agent 零摩擦接入 | Vue 3 / Web Component 适配器 + 外部 Agent 统一 CLI（`pull`/`progress`/`artifact`/`report`）+ 页内复验 API | A1–A4 | **completed** |
| [M7](milestones/M7.md) | 架构自守护与自动化发布流水线 | 架构适配度门禁 `check:arch` + GitHub Actions CI/CD 自动发版 + 效能与存储健康看板 | A1, A2, A5 | **completed** |

## 调整记录

- **2026-12-18（Round 0–6）**：完成 Phase 1（M0–M4），清零全部 25 项历史问题与工程债务；基于「最高效迭代、维护与设计使用」的终极目标，制定 Phase 2（M5–M7）整体演进路线。
- **2026-12-18（Round 7–8）**：连续完成 Phase 2 全部三个里程碑（M5–M7），9 项全量门禁全绿，进入全面收敛状态。
