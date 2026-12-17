# Annotation All 产品化发布与 Go-To-Market（GTM）推进规划

> 日期：2026-12-16  
> 角色视角：产品负责人（Product Owner）  
> 定位：基石文档 09 —— 从当前“架构与核心闭环已跑通”迈向“真正对外推出、可规模化使用”的完整推进路线、实验矩阵、发布门槛与冷启动策略。

---

## 1. 当前所处阶段判断

经过前序重构，Annotation All 已完成**工程与协议级闭环**：
- 零全局 Skill 污染（自托管 `/api/v1/agent/guides` + 半结构化零上下文 Prompt）；
- 双向 Agent 协议就位（`window.annotation` Operator + OpenCode V2 自动派发 + 外部 Agent 任务包）；
- Before / After 验证截图闭环、停滞感知与会话自愈、零依赖 CLI（`start`/`doctor`/`init`/`bind`/`guides`）均已通过全量自动化测试与实机验收。

但**“代码跑通”不等于“可对外发布（Product-Ready）”**。在真正 GTM 之前，必须完成从「开发者自用工具」到「陌生用户 3 分钟可上手的稳定产品」的跨越。

---

## 2. GTM 前五阶段推进路线

```text
[Phase A: 异构项目接入实验] → [Phase B: 种子用户盲测] → [Phase C: 分发与打包产品化] → [Phase D: 发布叙事与演示资产] → [Phase E: Go/No-Go 正式上线]
```

---

### Phase A：受控异构项目接入实验（第 1–2 周 · 发现真实边界问题）

**目标**：跳出自家 React 示例与控制中心，在 **4 类典型真实项目**中跑完整闭环，用真实业务复杂度暴露定位、路由、Prompt 与验收盲区。

| 实验编号 | 标杆项目形态 | 核心验证链路 | 重点观察与暴露的问题 |
| --- | --- | --- | --- |
| **Exp-1** | **复杂业务 SPA / 中后台**（Vite + React + 弹窗/Drawer/Portal + 动态路由） | 扩展标注 → OpenCode 自动派发 → After 截图 → 多轮验收 | Portal 挂载节点 CSS 选择器稳定性、跨页草稿切换、弹窗关闭后目标恢复、React 源码映射准确率。 |
| **Exp-2** | **Monorepo 多子应用**（Next.js / Turborepo，多个 `projectId` 共用同一仓库） | `window.appinfo`（含 `projectId`）+ 严格 CSP + 子目录 `workingDirectory` 绑定 | 严苛 CSP 下的身份声明兼容性、不同子项目并行派发是否串会话、子目录构建/测试路径是否清晰。 |
| **Exp-3** | **跨平台外部 Agent 协作**（不配对 OpenCode，使用 Claude Code / Cursor / Codex） | 提单（`unbound`）→ 复制「Agent 任务包」→ 外部 Agent 下载 Before 截图、修复、上传 After 截图并回写 `review` | 零上下文 Prompt 是否被非 OpenCode 模型 100% 理解、curl/HTTP 上传 base64 截图是否有摩擦、外部 Agent 漏回写 `report` 的概率。 |
| **Exp-4** | **非 React / 混合技术栈页面**（原生 HTML / Vue / 含同源 iframe 或 Canvas 区域） | 降级采集 + 控制中心阅读 + Agent 修复 | 无 React 诊断时 DOM 快照与定位信息是否足以支撑修复；边缘区域（跨源 iframe / Canvas）的提示是否清晰、无报错。 |

**实验记录与收敛机制**：
- 每个实验必须记录 5 个量化指标：**首次接入耗时**、**派发/交接成功率**、**After 截图回传率**、**首轮一次验收通过率**、**人工额外解释次数**。
- 实验暴露的每个问题按“领域模型/契约缺陷”而非“特判补丁”回收修复，并沉淀为回归测试。

---

### Phase B：种子用户盲测与摩擦力清零（第 2–3 周 · 检验易用性与心智模型）

**目标**：招募 **5–10 位非作者本人**的种子用户，在**无作者口头指导**的前提下，仅凭文档、CLI 与界面完成首次闭环。

**重点覆盖 3 类真实人群**：
1. **AI Coding 深度个人开发者（Vibe Coders）**：高频使用 OpenCode / Claude Code / Cursor，检验单人“页面标注 → 丢给 Agent → 看图验收”是否真的比“截屏贴对话框”更快更爽。
2. **前端 + 产品/设计二人协作组（局域网跨设备）**：产品/设计在自己电脑标注，研发机运行服务与 Agent，检验 `HOST=0.0.0.0`、局域网回调、控制中心并发操作体验。
3. **首次接触的新手开发者**：检验概念门槛（`window.appinfo`、扩展选项端口、离线副本同步、复制/保存/发送三者区别）是否一目了然。

**盲测重点排查的“隐形杀手”**：
- 首次安装到成功发出的**真实中断点**（卡在哪一步？看懂用了多久？）；
- 端口冲突、休眠唤醒、服务重启、扩展重载后的**异常恢复与错误提示可读性**；
- 用户对**隐私边界的顾虑**（是否一眼明白本地数据不上传云端、发送前可裁剪 React 诊断与截图）。

---

### Phase C：分发形态与工程发布产品化（第 3–4 周 · 把接入成本压到 60 秒）

当前最大 GTM 阻力是“需要 `git clone` + `npm ci` + `npm run build` + 加载未打包目录”。对外发布前必须打通两条零摩擦分发通道：

1. **服务端与 CLI 打包发布（npm）**：
   - 支持 `npx annotation-all start --host 0.0.0.0`、`npx annotation-all doctor`、`npx annotation-all init` 直接运行，用户无需克隆仓库即可启动控制中心。
   - 将控制中心构建产物（`extension/ui-build/library.js` 等）纳入 npm 发布包或构建钩子，确保开箱即用。
2. **扩展双通道分发**：
   - **GitHub Releases**：自动化脚本打包带版本号与 SHA-256 校验的 `annotation-all-chrome-vX.Y.Z.zip`（同步移除 `scripts/build-site.mjs` 中写死的旧版 checksum）。
   - **Chrome Web Store（上线筹备）**：整理 `<all_urls>` 权限合理解释（仅用于用户触发的跨站标注与 `captureVisibleTab`，默认不自动注入）、隐私政策页、商店截图与演示视频。
3. **版本一致性与发布门禁**：
   - 建立单一版本号源与发版检查脚本，确保 `package.json`、`extension/manifest.json`、官网下载链接与 Release 包严格一致。
   - 同步刷新官网 `site/index.html`（当前仍停留在旧版叙事），对齐「Web 视觉反馈与 Agent 验证闭环」「零全局污染」「Before/After 对比」核心卖点。

---

### Phase D：上线叙事、演示资产与冷启动切入（第 4 周 · 让价值 30 秒可见）

**核心定位一句话**：
- 中文：**把网页视觉反馈变成 Agent 可直接修复、可带图验收的工程闭环。**
- 英文：**Turn live web UI feedback into a verified Agent fix loop — with Before/After proof and zero global config pollution.**

**必备 3 件高转化发布资产**：
1. **60 秒一镜到底主演示视频（真实录屏，非概念动画）**：
   - 前 30 秒：真实页面点选 3 处 UI 问题 → 自动带 React 源码位置与截图 → 一键发送 → OpenCode 自动改代码并回传 After 截图 → 控制中心 10 秒对比点击「确认已解决」。
   - 后 30 秒：不配对任何工具，点击「复制 Agent 任务包」贴给 Claude Code / Cursor，外部 Agent 修复后同样把进度与 After 截图回写进控制中心。
2. **3 分钟可复现 Demo 剧本**：
   - 内置 React 示例页 + `npx annotation-all start` 一键命令，让任何评估者在 3 分钟内亲手跑完第一条闭环。
3. **差异化对比表（清晰回答“为什么不用直接截屏贴给 AI”）**：
   - 对比维度：精准定位（Shadow DOM/React 源码 vs 肉眼猜文件）、多问题管理（状态机 + 逐条 `feedbackId` vs 聊天记录淹没）、验收证据（Before/After 截图并排 vs 自己切页找状态）、环境洁净度（零全局 Skill 污染 vs 改全局配置）。

**冷启动种子渠道**：
- 第一波：OpenCode 社区、Claude Code / Cursor 开发者社区、GitHub（精准标签与 README 动图）。
- 第二波：Indie Hackers、X (Twitter) Build-in-Public、V2EX / 掘金技术向实战复盘（以「我们如何用 Annotation All 给自己做 Dogfooding 自动修 UI」为真实故事切入）。

---

## 3. 正式上线 Go / No-Go 验收红线

以下条件**全部满足**才进入公开发布（Public Launch），任一项不达标则继续打磨：

| 维度 | 量化验收标准（Go 标准） |
| --- | --- | 
| **接入效率** | 陌生开发者仅凭文档与 CLI，从零到跑通第一条端到端闭环 **≤ 5 分钟**；`doctor` 体检一次通过。 |
| **异构覆盖** | 4 类实验项目（复杂 SPA、Monorepo、外部 Agent、非 React 页）全部跑通且无未处理的致命 Bug。 |
| **闭环质量** | 实验样本中，After 验证截图成功上传率 ≥ 90%，逐条 `feedbackId` 回写成功率 100%，无数据丢失或状态卡死。 |
| **工程门禁** | `npm run build`、`npm test`、`npm run storybook:typecheck`、`npm run storybook:test`、`npm run test:browser` 100% 全绿；零旧版 MCP/SSE 过时文档残留。 |
| **分发就绪** | npm CLI 包与 GitHub Release 扩展 ZIP 均在干净机器（无本仓库源码环境）实测安装并跑通。 |
| **品牌与文档一致** | `README`（中/英）、官网 `site/`、文档站 `docs/docs-site/`、控制中心「接入与诊断」叙事 100% 统一。 |

---

## 4. 上线后迭代飞轮（Post-Launch）

1. **持续自我 Dogfooding**：官网、文档站与控制中心本身长期接入 Annotation All，所有 UI 迭代都走真实闭环，第一时间暴露自身摩擦。
2. **数据驱动下一阶段**：根据首批真实用户反馈决定优先级——例如按需开放 Canvas `TargetAdapter` 参考实现（基于已冻结的 `target-evidence-contract.md`）、补充运行时 Console/Network 错误证据采集开关、以及面向小团队的轻量质量复盘看板。
