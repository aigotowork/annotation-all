# Annotation All

[官网](https://annotation-all.aigotowork.work/) · [观看 30 秒介绍](https://annotation-all.aigotowork.work/#promo)

[![观看 Annotation All 产品介绍](assets/video/poster.jpg)](https://annotation-all.aigotowork.work/#promo)

[中文概览](README.zh-CN.md) · [English](README.en.md) · [快速开始](docs/QUICKSTART.md) · [架构设计](docs/ARCHITECTURE.md) · [反馈交付](docs/feedback-delivery.md)

**面向 Web 视觉反馈与 AI Coding Agent 自动化修复闭环的基础设施。**

Annotation All 由 Chrome Manifest V3 扩展、本机 Node.js + SQLite 控制中心服务与 OpenCode 插件组成，围绕**双向 Agent 协作**构建：

- **采集真实页面证据**：在跨页流程中点选 DOM/Shadow DOM/同源 iframe 元素，保留 React 组件树与源码位置，支持样式预览、布局/线框草稿、画笔与图片标注。
- **Agent-as-Operator（给 Agent 使用的页面工具）**：通过 `window.annotation` 跨世界对象 API（含 `extension/page-api.d.ts` 类型契约）与 `skills/annotation-all-operator/SKILL.md`，让浏览器 Agent 检查组件树、暂停/恢复标注层避免点击遮挡，并创建结构化反馈。
- **Agent-as-Resolver（反馈自动路由与闭环修复）**：页面通过 `window.appinfo` 声明稳定应用身份，提交冻结为不可变快照后自动路由到 OpenCode V2 绑定的项目、工作目录与主控 Agent；Agent 通过 `opencode-plugin/` 工具集拉取任务、下载截图并逐条回写回复，人类在控制中心验收。

[下载最新版](https://github.com/aigotowork/annotation-all/releases/latest) · [报告问题](https://github.com/aigotowork/annotation-all/issues) · [资源模型](design.md) · [服务契约](server/design.md)

## 安装

### 直接安装扩展

1. 在 [Releases](https://github.com/aigotowork/annotation-all/releases/latest) 下载文件名带 `chrome` 的 ZIP，解压到固定目录。
2. 打开 `chrome://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的目录。
3. 打开普通网页，点击扩展图标或按 `Cmd/Ctrl + Shift + Y`，点选元素写下第一条评论。

首次使用无需安装 Node.js 即可离线标注、截图、保存和复制本地 Markdown。同步、附件链接、控制中心和 OpenCode 自动处理需要[启动本机服务](#控制中心与本机服务)。

### 从源码构建

使用 Node.js 24+ 在仓库根目录安装依赖并构建扩展与控制中心界面：

```sh
npm ci
npm run build
```

- **Chrome**：在 `chrome://extensions` 开启开发者模式，加载 `extension/`。重新构建后在扩展管理页点击重新加载。
- **OpenCode 桌面端**：在浏览器设置的扩展管理中选择添加本地文件夹并选取 `extension/`。OpenCode 安装的是文件夹快照，重新构建后需再次选择该目录并确认替换（保留扩展 ID 和本地数据）。

开发时可用 `npm run dev` 自动构建。自动注入默认关闭，可在扩展选项的「网站自动注入」中按完整源（协议 + 主机 + 端口，如 `http://127.0.0.1:4397`）配置；详见[自动注入设计说明](docs/design/automatic-injection.md)。

### 标注练习示例

启动内置 React 订单示例（带 JSX 开发元数据，可采集真实组件路径与源码行列）：

```sh
npm run example:react
```

打开 [http://127.0.0.1:4397/](http://127.0.0.1:4397/)，点选订单状态或操作按钮即可看到 `OrdersPage → OrderTable → OrderRow → OrderStatus / OrderActions` 及 `examples/react/orders.jsx` 源码定位。纯 HTML 静态示例可用 `python3 -m http.server 4398 --bind 127.0.0.1 --directory examples` 启动。

## 网页标注使用

工具栏的 `#编号 · N 页` 是当前跨页草稿入口。草稿创建即获得正式数字编号，退出标注保留草稿，保存或发送成功后轮换为新编号的空草稿。

1. **网页批注**：点选元素创建画面标记并打开评论卡；卡片打开时可继续点选多个元素加入同一评论，支持开放 Shadow DOM 与同源 iframe。每条评论最多附加 5 个文件（单文件 2 MiB、合计 6 MiB）。
2. **样式预览、组件结构与布局/线框**：样式面板可实时预览文字、颜色、尺寸、Flex/Grid 等（不改动页面源码）；「组件结构」查看并聚焦 React 组件树；「布局编辑」与「线框」共享同一份父子层级布局草稿；「画笔」笔迹随草稿保存并进入截图。
3. **截图与图片编辑**：截图保留批注编号并自动隐藏工具栏与评论卡；图片编辑器支持文字、图形、定位评论拖动与橡皮擦。
4. **复制、保存与发送**：
   - **复制反馈**：在线时将当前草稿同步到本机服务并复制带本机资源/附件链接的 Markdown（不轮换草稿、不创建任务）；未连服务时离线复制纯 Markdown。
   - **完成并保存批注**：发布为本机库中的根资源并开始新草稿。
   - **发送反馈**：按统一发送策略（默认包含图片/文件与 React 诊断）冻结当前版本为不可变快照并提交到本机服务，进入 OpenCode 任务派发链路。

## 控制中心与本机服务

使用 Node.js 24+ 从仓库根目录启动单工作区服务（SQLite 持久化）：

```sh
export ANNOTATION_DB="$HOME/.local/state/annotation-all/annotation-all-library.sqlite"
npm run server
```

打开控制中心：[http://127.0.0.1:4400/library/](http://127.0.0.1:4400/library/)。

### Docker / 局域网部署

生产或共享局域网部署使用仓库内 `Dockerfile` 与 `docker-compose.yml`：

```sh
docker compose up -d --build
```

容器默认监听 `0.0.0.0:4400`，SQLite 持久化在 `annotation-all_annotation-data` volume。完整升级、备份和 OpenCode 配置见 [`docs/deployment-docker.md`](docs/deployment-docker.md)。

控制中心提供 3 个一级工作区：

1. **反馈收件箱**：以服务端任务状态为唯一真相源（无浏览器本地 `localStorage` 队列），按状态（待验收 / 处理中 / 需处理 / 未提交 / 已解决）与应用名筛选；详情顶部常驻任务状态横幅，支持查看进度与修复摘要、直达 OpenCode 会话、确认已解决、要求继续处理、重试，以及对未绑定任务补绑后一键派发。
2. **应用与路由**：配对本机或局域网 OpenCode 实例、启停自动派发、管理页面 `window.appinfo` 到 OpenCode 项目、仓库内工作目录与主控 Agent 的映射绑定，并展示自动发现的未绑定应用。
3. **接入与诊断**：提供前端 `window.appinfo` 接入片段、OpenCode 本地插件与 4 个 Skill 的安装指引、页面 API 速查与实时诊断状态。

服务默认监听 `127.0.0.1:4400`；如需跨设备访问，使用 `HOST=0.0.0.0 npm run server`（可信局域网免登录）。更改端口请设置 `ANNOTATION_PORT` 并在扩展选项中保持一致。扩展离线优先：本地写入与同步队列在同一 IndexedDB 事务提交，重连后按幂等键自动同步，并发冲突保留双方。

## 双向 Agent 协作

### 1. 声明应用身份并接入 OpenCode（Agent-as-Resolver）

在待标注页面加载前声明稳定的应用身份（随机开发端口与 URL 不参与路由匹配）：

```js
window.appinfo = {
  schemaVersion: 1,
  appId: "com.example.storefront",
  displayName: "Storefront",
  projectId: "checkout", // 可选，用于区分 monorepo 子项目
};
```

1. 打开控制中心 `/library/`，在 **应用与路由** 中点击「连接本机 OpenCode」（服务端通过 `PATH` 中的 `opencode pair` 自动配对，同机直连支持 `127.0.0.1`；跨设备时粘贴 `opencode pair` 生成的局域网链接并以 `HOST=0.0.0.0` 启动服务）。
2. 在同一页面为 `appId`（及可选 `projectId`）绑定 OpenCode 项目、仓库内工作目录与主控 Agent，并开启自动处理。
3. 提交反馈后，服务端按提交页面 `window.appinfo` 路由并创建显式任务（状态：`unbound` / `queued` / `dispatched` / `running` / `blocked` / `review` / `failed` / `resolved`）。未声明身份或未匹配绑定时任务明确记录为 `unbound`，可在控制中心补绑后一键派发。

**零全局 Skill 污染与自托管指南**：

- **服务自托管指南（默认，可跨机迁移）**：Annotation All **不要求**往 `~/.config/opencode/skills/` 安装任何全局 Skill。派发给 OpenCode 的半结构化 Prompt 以及控制中心一键复制的「Agent 任务包」均自带完整 5 步工作流与回写契约，并通过 `/api/v1/agent/guides`（`resolver.md`、`operator.md`、`visual-review.md`、`onboarding.md`、`page-api.d.ts`）按需拉取详细规范。
- **外部 Agent 双向闭环**：在控制中心任意已提交反馈（含 `unbound` 状态）点击「复制 Agent 任务包」，即可粘贴给 Claude Code、Cursor、Codex 或任意支持 HTTP 的 Agent；外部 Agent 读取附件并直接回写进度与逐条报告到本机控制中心进入 `review` 验收。
- **可选增强（`opencode-plugin/`）**：若希望 OpenCode 原生提供结构化 `annotation_*` 工具（`annotation_get_task`、`annotation_download_attachment`、`annotation_report_progress`、`annotation_upload_artifact`、`annotation_submit_report`），可将 `opencode-plugin/` 路径加入 `opencode.json` 的 `plugins` 数组；未安装插件时同样可通过纯 HTTP/`curl` 完成全流程。

### 2. 页面对象 API `window.annotation`（Agent-as-Operator）

开启扩展后，`window.annotation` 是当前文档的唯一对象入口，提供受控的跨隔离世界句柄。完整 TypeScript 契约见 [`extension/page-api.d.ts`](extension/page-api.d.ts)，面向浏览器 Agent 的操作规范见 [`skills/annotation-all-operator/SKILL.md`](skills/annotation-all-operator/SKILL.md)。

| 对象 | 核心属性与方法 |
| --- | --- |
| `session` | `state`（含 `active`、`paused`、`capturing`、`mode`、`ready`、`url`、`rootId`、`appinfo`、`pages`、`addresses`）；`flush()`、`save()`、`submit(options?)` |
| `toolbar` / `settings` | `setPaused(boolean)`（幂等暂停/恢复覆盖层）、`togglePause()`、`setDrawing(active)`、`setStructure(active)`、`setLayout(active)` / `markersVisible`、`showMarkers(visible)`、`autoSubmit`、`includeImages`、`includeReact`、`confirmBeforeSend` |
| `selection` / `structure` | `state`、`select(target)` / `state`、`focus(id)`、`setDepth(depth)`、`returnToFullPath()`、`annotate()` |
| `layout` / `drawing` | `state`、`set(property, value)`、`move({x,y})`、`order(index)` / `state`、`undo()`、`clear()` |
| `layout.canvas` | `state`、`mode("page" \| "wireframe")`、`select(id)`、`enter(id \| null)`、`importElement(target)`、`place(...)`、`edit(...)`、`reparent(...)`、`drop(...)`、`remove(id)` |
| `feedback` | `active`、`list()`、`get(id)`、`add(target, text)`、`format()` |
| `images` | `items`、`result`、`active`、`capture(region?)`、`open(id)` |
| 批注 / 评论编辑器 / 图片编辑器 | 批注：`id`、`state`、`editor`、`open()`、`update(text)`、`remove()`；评论编辑器：`setComment(text)`、`openImage(id)`、`save()`、`cancel()`；图片编辑器：`setTool(tool)`、`move(index, {dx, dy})`、`undo()`、`redo()`、`save()`、`cancel()` |

```js
// 浏览器 Agent 在真实交互验证前先暂停标注层，避免点击被拦截
window.annotation.toolbar.setPaused(true);
// ... 执行真实点击与状态验证 ...
window.annotation.toolbar.setPaused(false);
```

目标支持唯一 CSS 选择器或视口坐标 `{x, y}`；用 ` >>> ` 进入开放 Shadow DOM，用 ` ::frame ` 进入同源 iframe。删除批注、关闭编辑器、切换页面或结束会话后旧句柄失效，需重新读取。`window.annotation.subscribe(listener)` 订阅 `"images"` 与 `"workspace"` 事件。页面 API 支持 `images.capture()`、`session.save()` 与 `session.submit()`；特权截屏与持久化由扩展后台统一执行。

## 开发、Storybook 与测试

- `extension/domain/` 与 `extension/application/`：领域模型、资源地址、应用服务与契约（`library-contract.js`）。
- `extension/annotator.js`、`extension/image-editor.js`、`extension/page-api.js`、`extension/background.js`：注入覆盖层、图片编辑、跨世界句柄与特权截屏/同步。
- `server/`：SQLite 仓储（`repository.mjs`）、不可变提交快照（`submission.mjs`）、任务状态机（`agent-tasks.mjs`）、OpenCode 路由与派发（`agent-api.mjs`、`opencode.mjs`）。
- `ui/`：设计系统组件（`ui/design-system/`）、覆盖层与控制中心（`ui/overlay/`、`ui/library/`）以及独立 Storybook Fixture（`ui/stories/`）。
- `opencode-plugin/` 与 `skills/`：OpenCode V2 插件及双向 Agent Skill。

```sh
npm test
npm run build
npm run test:browser
npm run storybook        # 本地设计工作台 http://localhost:6012/
npm run storybook:test   # 组件交互与无障碍检查
npm run storybook:verify # 需先启动 6012 工作台
```

Storybook 仅用于开发与验证 Annotation All 自身 UI，静态构建产物位于被忽略的 `.cache/storybook/`；`extension/ui-build/` 与 `dist/` 亦为构建产物，不提交到 Git。

## 源码与许可

远端仓库为 [aigotowork/annotation-all](https://github.com/aigotowork/annotation-all)。本目录独立管理 Git、依赖与构建。
