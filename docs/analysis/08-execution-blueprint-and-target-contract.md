# Annotation All 端到端闭环优化方案与验收标准

> 日期：2026-12-16  
> 对应规划：基于 `07-product-value-chain-and-roadmap.md`，落地 Phase 1（P0）与 Phase 2（P1）核心能力，并确立面向未来的统一目标/证据契约（支持后续平滑接入 Canvas 等渲染体系）。

---

## 1. 本轮解决的核心断路

| 编号 | 价值链断路 | 设计与实现机制 | 验收条件 |
| --- | --- | --- | --- |
| **D1** | **验收不对称（Before 有图，After 无图）** | 新增 `agent_artifacts` 表（复用 `submission_blobs` SHA-256 去重）、`POST /api/v1/agent/tasks/:token/artifacts`、`GET /api/v1/library/artifacts/:hash`、插件工具 `annotation_upload_artifact` 及控制中心「Agent 验证截图」画廊；更新派发 Prompt 与指南要求 Agent 上传修复后截图。 | 单元/集成测试验证上传、幂等、MIME/大小校验与 `delivery()` 回显；控制中心收件箱可见 After 截图画廊并可点击查看原图。 |
| **D2** | **任务停滞不可观测与会话无法自愈** | 服务端 `#task()` 增加 `stalled`（`dispatched`/`running` 超过 15 分钟无进度更新）与 `ageMs`；`decide()` 新增 `action: "reset_session"` 删除 `agent_hosts` 绑定并推进轮次以新建 `ses_*`；控制中心展示停滞提醒与「重建会话并重派」按钮。 | 测试验证 `reset_session` 创建新 `sessionID` 且旧令牌失效；Storybook 与实机 UI 正确渲染停滞态与重派按钮。 |
| **D3** | **控制中心真实体验毛刺** | ① 修复 `server/repository.mjs` 在 `headers()`/`put()` 中写入 `value.header.feedbackSummary`（保留 `value.header.title` 为网页标题），使新旧数据的收件箱主标题均展示首条批注摘要；② 修复「接入与诊断」卡片 `.opencode-row` 排版，防止「复制代码」按钮被长描述挤换行；③ 多轮回复按轮次分组折叠（默认展开最新轮）。 | 实机 4400 截图核验：`#1065`/`#941` 等列表项主标题显示首条批注摘要；「接入与诊断」所有「复制代码」按钮均在右上角对齐不换行。 |
| **D4** | **首次接入与维护摩擦** | 新增零依赖 CLI `bin/annotation-all.mjs`（注册 `package.json` `bin`），提供 `start`、`doctor`、`guides`、`init`、`bind` 五个命令，覆盖服务启动、全链路体检、自托管指南读取、前端 `window.appinfo` 模板输出与无手工 JSON 绑定。 | `node bin/annotation-all.mjs doctor --url http://192.168.10.4:4400`、`guides`、`init` 实机运行返回 0 且输出准确诊断结果；新增 CLI 自动化测试覆盖。 |
| **D5** | **未来扩展契约前置（含 Canvas 等载体）** | 沉淀 `docs/contracts/target-evidence-contract.md` 定义 `TargetAdapter` / `TargetDescriptor` / `Verification Artifacts` 统一协议，并接入 `server/agent-guide.mjs` 自托管为 `/api/v1/agent/guides/target-contract.md`。 | `/api/v1/agent/guides` 返回 `target-contract` 且 `/api/v1/agent/guides/target-contract.md` 可直接读取。 |

---

## 2. 全量验收门槛

1. `npm run build` 无报错。
2. `npm test` 全部通过（含 Verification Artifacts、`reset_session`、CLI `doctor`/`init`/`guides`、自托管指南与外部 Handoff 闭环）。
3. `npm run storybook:typecheck` 与 `npm run storybook:test` 全绿。
4. `npm run test:browser` 全绿。
5. 重启 4400 实机服务（`192.168.10.4:4400`），执行 `node bin/annotation-all.mjs doctor --url http://192.168.10.4:4400` 验证健康，并用 Playwright 截图目视验收收件箱与「接入与诊断」页面零 `pageerror`。
