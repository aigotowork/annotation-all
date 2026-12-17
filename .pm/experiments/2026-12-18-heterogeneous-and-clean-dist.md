# 2026-12-18 · 异构项目接入与干净分发实测报告（M4 收敛实验）

## 实验矩阵与结果

| 实验编号 | 场景 | 执行载体 | 结果 | 关键证据 |
| --- | --- | --- | --- | --- |
| **Exp-1** | 复杂业务 SPA + React 订单流 + 扩展离线/在线闭环 | `tests/browser/library.test.mjs`, `library-console.test.mjs`, `opencode.test.mjs` | **PASS** | 跨页草稿、DOM/React 诊断、多轮 OpenCode 派发与验收全通 |
| **Exp-2** | Monorepo 多子应用 + 严格 CSP（`script-src 'self'`） | `tests/browser/heterogeneous-intake.test.mjs` | **PASS** | 暴露并沉淀关键规律：严格 CSP 下无扩展采集须通过 `page.addInitScript({ content })` 注入 `inspect.js`，已同步更新 `visual-review/SKILL.md` 与 `server/agent-prompt.mjs` |
| **Exp-3** | 无 OpenCode 外部 Agent 双向闭环 + 干净 `npm pack` 零克隆启动 | `verify-clean-dist.mjs` + `tests/opencode-plugin.test.mjs` | **PASS** | 解压 `annotation-all-0.2.0.tgz`（611.3 kB，零 `node_modules`）在隔离目录启动服务，`/library/` 200、`doctor` OK、`submit` CLI → `handoff` → `progress` → `artifacts` → `report` → `review`、`backup` 与 `gc` 全部一次通过 |
| **Exp-4** | 非 React 页面（Portal 弹窗 + 桥接 Canvas + 跨源 sandbox iframe + 运行时 404 错误） | `tests/browser/heterogeneous-intake.test.mjs` + `tests/target-adapters.test.mjs` | **PASS** | `CanvasSceneAdapter` 解析 `CheckoutCard`、`CrossOriginFrameAdapter` 输出同源隔离边界提示、`RuntimeEvidenceCollector` 捕获 404 失败请求并成功提单 |

## 新发现与即时收口

1. **严格 CSP 下 `inspect.js` 注入方式**：内联 `addScriptTag({ content })` 会被 `script-src 'self'` 拦截；改用 CDP `addInitScript` 后稳定生效。已将此工程经验回写到自托管指南 `skills/annotation-all-visual-review/SKILL.md` 与 `server/agent-prompt.mjs`，确保陌生 Agent 首次盲测不踩坑。
2. **零克隆分发包体积与完整性**：`annotation-all-0.2.0.tgz` 为 611.3 kB（76 文件），包含构建后的控制中心与全部自托管指南，零外部运行时依赖。
