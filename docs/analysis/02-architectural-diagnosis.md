# 现状架构诊断与结构性缺陷清单

> 日期：2026-12-16  
> 定位：项目基石文档 02 —— 基于当前仓库源码与真实联调经验，逐项暴露架构、领域模型、接口契约与体验上的根因缺陷。

---

## 一、领域模型与服务端架构缺陷

### 1. 连接凭据泄露进任务快照（领域边界严重错位）
- **位置**：`server/agent-tasks.mjs:87-92`
- **现状**：`enqueue()` 在创建任务时，把 `config.token`（OpenCode 的认证令牌）连同 `url`、`annotationUrl` 一起序列化写进了每条 `agent_tasks.scope` JSON。
- **根因问题**：
  - **连接凭据属于 OpenCode Connection 聚合，不属于 Task Snapshot**。任务快照应该冻结“业务路由目标”（`appinfo`、`openCodeProjectId`、`workingDirectory`、`agentId`），而不应冻结易变的认证凭据。
  - 一旦用户重新执行 `opencode pair` 更换令牌，所有已排队或待重试的旧任务都会因为继续使用冻结在 `scope` 里的旧 `token` 而全部 401 失败。
  - 凭据被冗余复制到任务表中，违反了“凭据集中受控管理”的安全边界。

### 2. 双轨代理协议分裂，状态模型与入口逻辑打架
- **位置**：`server/collaboration.mjs`、`server/agent-api.mjs`、`server/agent-tasks.mjs`、`server/index.mjs:85`
- **现状**：服务端同时维护两套平行的 Agent 协作通道：
  - **轨道 A（旧版）**：`/mcp` + `/api/v1/events` (SSE) + Webhook，依赖环境变量 `ANNOTATION_AGENT_TOKEN`，只支持 `list_submissions` / `get_submission` / `read_attachment` / `reply_to_feedback`，**没有任务状态机、没有轮次、没有 `review`/`resolved` 验收概念**。
  - **轨道 B（新版）**：`/api/v1/agent/tasks/:token` + OpenCode V2 轮询派发，无认证头（能力链接），拥有完整 `queued → dispatched → running → blocked/review/failed → resolved` 生命周期。
- **后果**：
  - `server/index.mjs:85` 出现 `!token?.trim() && !repository.agentTasks.config().enabled` 的拼补判断；
  - 文档严重分裂：`docs/MCP-AGENT-GUIDE.md`、`docs/ARCHITECTURE.md`、`docs/QUICKSTART.md`、`docs/feedback-delivery.md` 仍以旧 MCP 体系为主叙事，与当前真实代码（OpenCode V2 + `appinfo`）脱节。

### 3. OpenCode 配置模型残留 V1 单项目字段，与 V2 多应用绑定混杂
- **位置**：`server/agent-api.mjs:56-58, 113-116`、`ui/library/opencode.jsx:37-55`
- **现状**：`opencode-config` 里同时存着 V1 遗留的顶层单项目字段（`projectId`、`projectName`、`agentId`、`agentName`）和 V2 的多应用列表 `bindings[]`。
- **后果**：前端 `OpenCodeForm` 中 `selection.projectId` 既代表“已保存的全局默认项目”又充当“正在新增绑定时的临时下拉框状态”，导致按钮逻辑（`stopping` / `changed` / `connected`）极其晦涩，用户完全看不懂“顶部显示的已配置项目”和“下面的页面项目绑定”是什么关系。

### 4. 未绑定身份时静默跳过派发，缺乏可观测性
- **位置**：`server/agent-tasks.mjs:81-93`
- **现状**：如果提交时页面没有 `window.appinfo`，或者 `appId/projectId` 未在服务端登记绑定，`enqueue()` 直接 `return`。
- **后果**：
  - 服务端成功创建了 `submission`，但没有创建 `agent_task`，也没有记录“为何未派发”；
  - 用户在后台只看到「已提交 · 等待回复」，误以为 Agent 已经接单，实则永远不会有人处理，也无法在后台一键“为该提交补绑应用并派发”。

### 5. 本机配对与局域网监听假设过于脆弱
- **位置**：`server/agent-api.mjs:34-44, 64-68, 100-107`、`ui/options.jsx:130`
- **具体硬伤**：
  1. `localPairLink()` 硬编码在 `dirname(process.execPath)` 下查找 `opencode` 二进制文件。使用 nvm / Volta / Homebrew 管理 Node 时，`node` 与 `opencode` 根本不在同一目录，导致“连接本机 OpenCode”必然报错。
  2. `callbackUrl()` 强制要求浏览器必须通过局域网 IP 访问素材库，否则拒绝保存配置；而扩展选项页 `ui/options.jsx:130` 提供的链接却是 `http://127.0.0.1:4400/library/`，用户顺着扩展入口打开反而无法开启自动处理。
  3. 本机开发场景下（Annotation All 与 OpenCode 在同一台机器运行），`checkListener()` 依然强制要求 `HOST=0.0.0.0` + 私有 IPv4，增加了不必要的启动门槛。

### 6. 历史迁移补丁残留
- **位置**：`server/agent-tasks.mjs:51-73`（`#migrateIds()`）、`server/agent-api.mjs:149`（正则兼容 43 位旧 token）、`server/opencode.mjs:32, 36`（兼容 36 位旧 UUID session/message ID）。
- **问题**：项目尚未上线，这些兼容分支增加了理解与维护成本，应在重构时彻底清除。

---

## 二、“工具给 Agent 用”方向的严重缺位

### 7. 没有面向外部 Agent 的 Skill 与操作契约文档
- **现状**：仓库 `.agents/skills/` 下仅有 7 个 Storybook 自身开发用的 Skill（`write-stories`、`ui-review`、`component-docs` 等），**没有任何教 Agent 如何使用 Annotation All 的 Skill**。
- **后果**：外部 Coding Agent / Browser Agent 不知道 `window.annotation` 存在、不知道如何发现成员、不知道如何正确暂停标注层以验证页面交互、也不知道如何与 4400 服务的反馈 API 配合。

### 8. `window.annotation` 能力不完整，无法独立完成闭环
- **位置**：`extension/annotator.js:81-314`、`README.md:164`
- **现状**：页面 API 支持读取状态、添加/修改批注、调整样式与布局、操作图片编辑器，但**明确禁止或未暴露**：
  - 触发页面截图 / 选区截图；
  - 保存草稿到素材库 / 提交反馈；
  - 读取当前页面的 `window.appinfo` 解析结果与服务端绑定状态；
  - 清晰的覆盖层遮挡控制（实测中，OpenCode Build Agent 在验证自己修复的 React 订单页时，因为标注层处于激活状态挡住了页面按钮点击，导致无法完成真实交互验收）。

### 9. OpenCode 接入停留在“裸文本 Prompt + curl”阶段
- **位置**：`server/agent-tasks.mjs:213-218`
- **现状**：服务端只是往 OpenCode 主控会话发了一段拼接的中文提示词，要求 Agent 用 `curl` 去 `GET` / `POST` 任务链接。
- **局限**：
  - 缺乏结构化工具定义（Schema 校验、附件自动下载到本地临时目录、自动重试与幂等 `requestId` 管理）；
  - 提示词一改，行为不可控；不同模型对 `curl --json` 的转义与字段遵守程度参差不齐；
  - 无法复用为标准的 OpenCode 插件或 Skill，也无法让 Agent 主动查询队列、关联上下文或回溯历史轮次。

---

## 三、管理后台（`/library/`）的架构错位与体验问题

### 10. 产品心智倒置：以“通用资源树”为中心，而非“反馈与任务闭环”
- **位置**：`ui/library/index.jsx`、`ui/catalog.jsx`、`ui/library/editor.jsx`
- **现状**：
  - 顶部主按钮是「新建批注」，`…` 菜单里是「登记 React 组件」「导入文件或图片」「下载最近保存的反馈」，最后一行才藏着「OpenCode 设置」。
  - 左侧目录展示的是“所有根素材”，列表行只有 `#编号 + 标题 + URL + 类型 + 日期`，**完全看不到应用名（`appId`）和 Agent 任务状态（排队/处理中/待审查/失败/已解决）**。
  - 进入详情页后，核心的 Agent 交付与验收区域（`DeliveryPanel`）默认折叠成一条细栏，用户需要展开才能看到处理摘要、逐条回复和「确认已解决」按钮。

### 11. 三套“处理状态”并存，用户认知混乱
- **位置**：`ui/library/layouts/workspace.jsx:48-71`、`ui/library/delivery.jsx:8-11`
- **现状**：
  1. 左侧筛选 tab「全部 / 待处理 / 已处理」和详情页「标为已处理」按钮，读写的是浏览器 `localStorage`（`ReviewQueue`），纯本地、换端即丢；
  2. 提交回执显示「已提交 · 等待回复」；
  3. OpenCode 任务显示「排队中 / 已投递 / 处理中 / 等待审查 / 需要补充 / 处理失败 / 已确认解决」。
- **问题**：用户点完「确认已解决」，左侧「待处理」列表里这条反馈依然还在，必须再点一次「标为已处理」；反之亦然。两套状态语义高度重叠却互不联动。

### 12. 配置与控制面三端割裂
- **现状**：
  - 自动注入网站、服务端口、发送策略（图片/React/确认/自动发送）在 **Chrome 扩展选项页**（`options.jsx`）；
  - OpenCode 配对与应用绑定在 **网页版素材库的二级弹窗**（`opencode.jsx`）；
  - 扩展内置素材库（`chrome-extension://.../library/index.html`）甚至直接隐藏了 OpenCode 设置入口（`!isExtension`）。
- **问题**：用户无法在一个统一的控制面里看清“我的整套系统现在接通了没有、哪些项目绑定了哪个 Agent、当前有哪些任务卡住了”。

### 13. 缺少全局可观测性与运维动作
- **现状**：
  - 无法按应用（`appId`）或按任务状态筛选反馈；
  - 无法看到 OpenCode 主控会话 ID / 跳转链接（用户想点进 OpenCode 看 Agent 正在干什么，找不到入口）；
  - 无法在后台修改已有绑定（只能删除重建），也无法选择或校验 OpenCode 项目下的子目录（只能手敲绝对路径）；
  - 任务处于 `dispatched` 但 Agent 长时间无响应时，后台没有“人工干预 / 重新派发 / 取消”手段。
