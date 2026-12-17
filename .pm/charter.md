# Annotation All 产品章程（Charter）

> Annotation All 是**面向 Web 视觉反馈与 AI Coding Agent 自动化修复闭环的基础设施**。
> 本文档是所有产品判断、架构取舍与优先级排序的唯一价值锚点。

## 一、项目目标

**一句话**：把网页上的视觉与交互反馈，变成 Coding Agent 可精准定位、可自动修复、可带 Before/After 证据回写并由人类高效验收的工程闭环——零全局配置污染、离线可用、开箱即用。

## 二、用户画像与价值链路

| 角色 | 核心场景与痛点 | 完整价值链路 |
| --- | --- | --- |
| **人类评审者 / 开发者 / 产品设计** | 在真实网页发现 UI/交互问题，直接截屏贴聊天窗口缺少精准 DOM/React 源码位置、多条反馈易被聊天淹没、修完难核对 Before/After | 安装扩展 → 页面点选/画笔/布局标注（离线优先） → 一键复制 Markdown 或发送冻结快照 → 控制中心实时看进度与 Before/After 对比 → 一键确认解决或发起下一轮返工 |
| **Browser / Reviewer Agent（Agent-as-Operator）** | 浏览页面做视觉走查时，标注层易遮挡点击；无扩展环境（Playwright/Headless）难以采集一致的 DOM/React 证据 | 拉取自托管指南 → 暂停覆盖层（`window.annotation`）或通过统一采集器采集证据 → 聚合高信噪比反馈 → 一键提交入控制中心 |
| **Coding / Resolver Agent（Agent-as-Resolver）** | 收到模糊的文字反馈找不到源码；不知如何下载附件、上报进度、上传 After 截图与回写报告；环境要求改全局 Skill 造成污染 | 经 OpenCode 自动派发或外部 Agent 任务包接单 → 用 12 位能力链接拉取快照与附件 → 根因修复并真实构建/浏览器验证 → 上传 After 截图并逐条回写 `feedbackId` 报告进入 `review` |

## 三、价值锚点（所有 Task 必须对齐以下锚点）

| 锚点 ID | 锚点 | 判断标准 |
| --- | --- | --- |
| **A1 · 精准与可靠** | 证据不失真、状态不丢不错 | DOM/Shadow DOM/iframe/React/附件与不可变快照地址稳定；离线同步与幂等回写零丢失；任务状态机为唯一真相源 |
| **A2 · 极简上手** | 60 秒启动、3 分钟跑通首条闭环 | 零克隆分发（npm CLI + 标准 Release ZIP + 精简 Docker）；配置自发现、带连通性检测与自解释错误，无隐藏本机假设 |
| **A3 · 双向 Agent 友好** | 零全局污染、双通道一致、协议自描述 | 无论有扩展还是无扩展、OpenCode 还是外部 Agent（Claude Code/Cursor/Codex），都能仅凭自托管指南与契约稳定完成闭环 |
| **A4 · 极致验收体验** | 安静、克制、信息层级清晰 | 覆盖层、扩展设置页与控制中心视觉与交互统一；Before/After 对比高效；无裸表单、无阻塞弹窗、无啰嗦大卡片 |
| **A5 · 架构洁净** | 领域模型清晰、契约单一、零历史包袱 | 无巨型过程式单体、无双轨兼容字段、无重复采集实现、无写死环境 IP/校验和、外部依赖边界隔离 |

## 四、核心能力体系与信息归属表

> 每一类事实只允许一个权威来源，其余位置必须派生或被测试守护。

| 事实类别 | 权威来源 | 消费/派生方 |
| --- | --- | --- |
| 资源地址、聚合与关系模型 | `extension/domain/resource*.js`、`design.md` | 扩展应用层、SQLite/IndexedDB 仓储、Markdown 导出 |
| 库操作契约（UI / 扩展 / HTTP 共用） | `extension/application/library-contract.js` | `ResourceLibrary`、`BrowserLibrary`、`WebLibrary`、`server/index.mjs` |
| 浏览器对象契约（Agent-as-Operator） | `extension/page-api.d.ts` + `extension/infrastructure/document-objects.js` | `page-api.js`、自托管指南 `/api/v1/agent/guides/page-api.d.ts` |
| 统一目标与证据契约 | `docs/contracts/target-evidence-contract.md` | DOM/React 采集器、服务端 `Submission`、未来 Canvas/Vue 适配器 |
| 不可变提交、任务状态机与能力 API | `server/submission.mjs`、`server/agent-tasks.mjs`、`server/design.md` | 控制中心、`opencode-plugin/`、外部 Agent 任务包 |
| 自托管 Agent 指南 | `skills/*/SKILL.md` + `server/agent-guide.mjs` | `/api/v1/agent/guides/*`、Prompt 生成器、CLI `guides` |
| 版本号与发版产物 | `package.json`（目标收口为唯一版本源） | `extension/manifest.json`、`opencode-plugin/package.json`、Release ZIP、官网下载 |
| 产品治理与演进状态 | `.pm/`（本工作台） | 所有贡献者与协作 Agent |

## 五、技术栈与开源策略

- **继续坚持**：Node.js 24+（零重型框架服务端 + 内置 `node:sqlite` + `node:test`）、React 19 + TanStack Query + Lucide Icons + SCSS Modules + esbuild（扩展与控制中心）、Storybook 11 + Vitest + Playwright（UI 质量与端到端验证）。
- **治理方向**：移除生产 Docker 镜像中的 devDependencies 臃肿；消除对外部未锁定 tarball 的构建脆弱性；将 OpenCode V2 协议细节收敛到独立适配层与能力协商契约，降低上游变更冲击。
