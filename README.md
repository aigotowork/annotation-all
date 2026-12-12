# Annotation All

[官网](https://annotation-all.aigotowork.work/) · [观看 30 秒介绍](https://annotation-all.aigotowork.work/#promo)

[![观看 Annotation All 产品介绍](assets/video/poster.jpg)](https://annotation-all.aigotowork.work/#promo)

[中文概览](README.zh-CN.md) · [English](README.en.md) · [快速开始](docs/QUICKSTART.md) · [官网部署](docs/site-deployment.md)

**在网页上指出哪里要改，把截图、评论和组件位置一起交给开发者或 AI 编程助手。**

Annotation All 是一款 Chrome Manifest V3 扩展，配有本机素材库。评审结账流程时，你可以在购物车页圈出价格，在确认页点选提交按钮，再把两页的意见放进同一份反馈。开发者打开反馈，就能看到每条评论对应的页面和元素。

- **直接在页面上试改。** 预览文案、颜色和布局，或切到线框模式重新排列区块，不改动网页源码。
- **保留技术上下文。** 在提供开发信息的 React 页面上，查看组件树和源码位置。
- **整理和交付。** 在本地搜索、引用和导出素材，或复制带截图及附件链接的 Markdown。[反馈交付说明](docs/feedback-delivery.md)

[下载最新版](https://github.com/aigotowork/annotation-all/releases/latest) · [报告问题](https://github.com/aigotowork/annotation-all/issues) · [资源模型](design.md) · [服务契约](server/design.md)

## 安装

### 直接安装扩展

1. 在 [Releases](https://github.com/aigotowork/annotation-all/releases/latest) 下载文件名带 `chrome` 的 ZIP，解压到固定目录。
2. 打开 `chrome://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的目录。
3. 打开普通网页，点击扩展图标或按 `Cmd/Ctrl + Shift + Y`。点选一个元素，写下第一条评论。

首次使用无需安装 Node.js，即可标注、截图、保存、导出和复制本地 Markdown。同步、附件链接和代理交付才需要[启动本机服务](#网页素材库与本机服务)。服务使用下方源码目录，扩展 ZIP 不包含服务端。

### 从源码构建

用 Node.js 24+ 从 annotation-all 仓库根目录安装锁定的依赖并构建扩展 UI：

```sh
npm ci
npm run build
```

- **Chrome**：在 `chrome://extensions` 开启开发者模式，用「加载已解压的扩展程序」加载 `extension/`。更新构建后在管理页重新加载扩展。
- **OpenCode 桌面端**：在浏览器设置的扩展管理中选择添加本地文件夹，选取同一个 `extension/`。OpenCode 安装的是文件夹快照。更新构建后，再次选择原安装文件夹并确认替换；这会保留扩展 ID 和现有素材。只刷新网页或重启服务不会更新插件。

打开普通网页，点击扩展图标「Annotation All」，或使用浏览器为该扩展分配的快捷键（默认 Cmd/Ctrl + Shift + Y，可在 `chrome://extensions/shortcuts` 核对）。两者都能打开标注栏。开发时可用 `npm run dev` 自动构建；更新已安装插件后，再打开素材库或刷新标注页。

自动注入默认关闭。在扩展选项的「网站自动注入」添加网站根地址，例如 http://127.0.0.1:6012。已打开和新加载的顶层网页仅在协议、主机、端口都匹配时自动显示标注栏。直接点击「可见区域截图」或「选区截图」即可将图片加入反馈。移除网站后刷新页面即可退出。

自动注入的权限和匹配契约见[设计说明](docs/design/automatic-injection.md)。

### 标注练习示例

从 annotation-all 仓库根目录启动真正的 React 订单示例：

```sh
npm run example:react
```

打开 [React 订单管理](http://127.0.0.1:4397/)。支持搜索订单号或客户、按状态筛选、完成／取消／重新打开订单，以及重置示例。数据仅在当前页面内存中，刷新恢复。示例复用本项目锁定的 React、React DOM、Vite 和 React 插件，本地提供所有依赖，无 CDN、扩展 UI 或历史工程依赖。

使用开发服务器查看组件与源码：选择客户、状态或按钮，可获得 `OrdersPage → OrderTable → OrderRow → OrderStatus / OrderActions` 等真实组件路径；Vite 的 JSX 开发运行时提供 `examples/react/orders.jsx` 的文件及行列信息。组件和来源信息的展示由已启用的扩展负责。服务关闭 HMR，手动刷新加载修改，避免打断标注。`npm run example:react:build` 可构建到 `examples/react/dist/`；生产构建会移除 React 开发元数据，源码检测练习请使用上面的开发命令。

纯 HTML [静态练习页](examples/index.html) 继续独立提供，不含 React 组件或 JSX 来源：

```sh
python3 -m http.server 4398 --bind 127.0.0.1 --directory examples
```

打开[静态练习页](http://127.0.0.1:4398/)，页内也提供 React 示例入口。首次安装从空库开始；原位更新继续使用同一扩展 ID 下的素材库。

## 使用

工具栏的 `#编号 · N 页` 是当前跨页草稿入口。草稿开始即取得正式数字编号，页面标记、复制和发布沿用同一地址；点击入口可查看所有页面的内容。保存会先展示完整范围；发送默认按统一策略直接提交，开启「发送前确认范围」后先核对跨页范围。退出标注会保留草稿；保存或发送成功后创建新编号的空草稿。

1. **网页批注。** 点选网页元素立即创建画面标记并打开评论卡；取消尚未保存的新评论会移除它。在卡片打开时点选其他元素，把它们加到同一条评论。也可以选中开放 Shadow DOM 内的控件，例如网页版素材库的目录条目。正文用 `[100.1.1]` 这类完整 ID 引用已发布素材；同条评论新添加的素材在草稿中显示相对引用，发布时解析为完整 ID。按「＋」搜索根素材，或点「查看内部」逐层选择要引用的条目。每条评论最多添加 5 个文件，单个 2 MiB、合计 6 MiB。
2. **预览调整。** 评论卡的滑杆打开元素样式面板，可以调整文字、颜色、字体、圆角等。类作用域仅影响当前文档或开放 Shadow Root 内的匹配项。取消、删除或退出会撤销相应预览；页面源文件不变。可以独立拖动编号和工具栏；编号位置不改变目标元素。可进入同源 iframe；跨源 iframe 和 canvas 以外层元素为目标。
3. **结构、布局和笔迹。** 「组件结构」悬停显示最近的 React 组件；点击固定后默认显示两层子树。可逐层展开、聚焦并在页面高亮，或对原目标发起批注。「布局编辑」可加入真实页面元素，也可放入容器、按钮和其他占位区块；在树里进入容器、改顺序，在画布拖动，或在区块表单调整位置、大小和评论。「线框」隐藏原页面，使用同一份布局草稿。布局保存、复制及发送都保留父子层级与容器局部坐标。评论卡的样式面板仍可预览宽高、间距和 Flex/Grid 属性。用「画笔」绘制并撤销笔迹，按 Esc 返回元素点选；笔迹随草稿保存并进入截图。
4. **截图、保存、复制和发送。** 截图属于草稿，可编辑、复制或下载。「完成并保存批注」发布到素材库并开始新草稿。「复制反馈」将当前跨页草稿快照（包括尚在编辑的评论与附件）上传并同步到本机素材库服务，生成带可访问资源 API 与附件链接的 Markdown 并复制，同时保留当前草稿和编辑状态；未绑定服务时可离线复制不含附件链接的 Markdown，已绑定服务不可达时提示上传失败。「发送反馈」按工具栏设置和扩展选项中统一的发送策略（默认包含图片/文件和 React 诊断）直接保存并排队发送当时的版本；开启「发送前确认范围」后会在发送前展示跨页范围与当前策略摘要。启用「自动发送」后，保存页面反馈时也会按同一策略自动排队发送。「打开素材库」可查看保存的反馈和代理回复。
5. **管理与复用。** 素材库按名称、编号、类型或页面搜索已发布的根素材。打开根后，可沿「收纳」关系继续浏览内部素材。可以登记 React 组件（名称和来源）、导入文件或发布独立批注；素材详情中的「写批注」会把评论收纳在该素材下。评论可有多个目标，图片目标可填像素点或矩形，文件目标可填行范围。打开目标即可看到关于它的评论。
6. **移动、发布和导出。** 内部素材的地址由根 ID 和逐级的本地 ID 组成；改名和调整顺序不影响引用。移动到其他归属、发布为独立素材或删除后，旧地址显示缺失，可手动移除相关引用。导出包含所选条目、沿关系可达的素材和缺失地址；也可下载最近保存的网页反馈。素材库自动保存编辑草稿。
7. **整理证据。** 在批注编辑区直接粘贴、拖入或多选图片和文件。可排序或移除，附件随批注共同发布，不占用独立待办。已有关联的附件需先处理关联。目录支持 `#102` 和 `#102.1`，后者定位到所属根。当前阅读项离开筛选结果时，可撤销处理或切换到下一条。

截图时，画面保留批注编号，工具栏与评论卡暂时隐藏。在图片编辑器里，文字工具点空白新建、点已有文字编辑；使用其他绘图工具时也可双击文字编辑。拖动已有文字、图形或定位评论即可移动；橡皮擦仍用于擦除画笔和图形。

## 网页素材库与本机服务

使用 Node.js 24+，从 annotation-all 仓库根目录启动单工作区素材库。SQLite 文件会保留已保存内容：

```sh
export ANNOTATION_DB="$HOME/.local/state/annotation-all/annotation-all-library.sqlite"
npm run server
```

打开[网页素材库](http://127.0.0.1:4400/library/)，可以浏览、编辑、查看关系与截图、导出素材。它与扩展使用同一套 React 界面和对象 SDK，直接读写服务的 SQLite 库。采集网页批注和截屏仍在扩展内进行。

按上面的宿主安装步骤更新扩展，即可使用自动同步。服务仅监听 `127.0.0.1`，默认端口为 `4400`。本机浏览和同步无需令牌。如果用 `ANNOTATION_PORT` 改了服务端口，在扩展选项里填入同样的端口，重新打开已有的标注会话和素材库标签页。

要启用 Agent 提交与回复，服务启动时需加载 `ANNOTATION_AGENT_TOKEN`。若已将该变量配置在仅当前用户可读写的 `agent.env` 中，重启时从仓库根目录用以下命令代替上面的启动方式：

```sh
ANNOTATION_DB="$HOME/.local/state/annotation-all/annotation-all-library.sqlite" \
  node --env-file="$HOME/.local/state/annotation-all/agent.env" server/index.mjs
```

扩展第一次连接本机服务时预领根 ID 号段。离线时仍可发布并获得永久地址；尚未领号或号段耗尽时使用副本专属的离线编号。已发布内容和同步队列在同一 IndexedDB 事务保存，再同步到 SQLite。点击「打开素材库」可在线打开网页详情，离线可进入插件内的详情。后台定时重试，也可点「立即同步」。网页端已提交的修改会更新插件的离线副本；冲突会保留双方，其他独立记录继续同步。详见[对象 SDK 与服务端契约](server/design.md)。



### 代理协作

在收件箱打开已发布的根批注或页面反馈，点击「发送给 Agent」。先保存草稿，再核对当前版本、正文、批注数量和附件清单。图片/文件与 React 诊断可以分别选择。只有反馈内收纳的证据会随提交交付，其他根素材的引用不会上传。网页复制出的 `127.0.0.1` 地址仅供本机使用。重复提交同一版本和范围返回原回执。

「已提交」表示本机协作服务保存了快照，不表示某个 Agent 已阅读或完成。点击提交状态查看编号、时间和回复。「标为已处理」是个人队列动作。未配置协作服务时仍可保存和复制。审查记录见 [反馈体验审查](docs/feedback-review.md)。

反馈收件箱在桌面端优先打开最近更新的页面反馈。目录和批注行的复制按钮会复制对应已保存版本的 Markdown。网页详情展示直接收纳的批注正文和可用的代理回复。处理标记按根素材版本保存在当前浏览器、当前来源，更新后需要重新标记。复制和标记均不会发送提交。

启动服务时设置 `ANNOTATION_AGENT_TOKEN`。代理使用 Streamable HTTP：`http://127.0.0.1:4400/mcp`，请求头 `Authorization: Bearer <token>`。工具为 `list_submissions`、`get_submission`、`read_attachment`、`reply_to_feedback`。订阅 `GET /api/v1/events` 使用相同令牌，重连时传入 `Last-Event-ID`。设置 `ANNOTATION_WEBHOOK_URL` 可将同一事件按顺序投递给接收方；`ANNOTATION_WEBHOOK_TOKEN` 为可选的出站令牌。接收方按 `Idempotency-Key` 去重。详见[服务端契约](server/design.md#代理协作)。

## 页面 API

开启扩展后，`window.annotation` 是当前文档的唯一对象入口。页面获得扩展对象的跨环境句柄。`Object.keys(handle)` 可发现成员，`state` 返回快照；`feedback.format()` 异步获取当前草稿的 Markdown。

点选元素创建批注时，一个 DOM 目标只生成一个资源。React 组件路径、可用源码和 props、state、hooks 诊断保存在同一目标的 `component` 和 `diagnostic` 字段；`details` 保存 class、HTML 属性、内联样式、相对同标签默认样式发生变化的计算 CSS，以及非默认 DOM property。卡片的「详细信息」只查看 DOM 详情，React 诊断不在评论卡或详情预览中展开；代理仍可通过目标资源地址读取并格式化这些证据。保存评论时更新主目标快照，其他目标保留点选时的快照。默认 Markdown 展示定位、React 路径和源码摘要，不展开详细 CSS、props、state 或 Fiber 数据，也不生成独立 React JSON 附件。

工具栏「组件结构」可查看所选元素的组件路径，聚焦其中一段，或直接对同一元素发起批注。页面对象的 `structure` 提供 `state`、`focus(id)`、`returnToFullPath()` 和 `annotate()`。

| 对象 | 属性与方法 |
| --- | --- |
| `session` | `state`：`active`、`paused`、`capturing`、`mode`、`ready`、`url`；`flush()` 等待当前草稿写入确认 |
| `toolbar`／`settings` | `togglePause()`、`setDrawing(active)`、`setStructure(active)`、`setLayout(active)`／`markersVisible`、`showMarkers(visible)`、`autoSubmit`、`includeImages`、`includeReact`、`confirmBeforeSend` |
| `selection`／`structure` | `state`、`select(target)`／`state`、`focus(id)`、`setDepth(depth)`、`returnToFullPath()`、`annotate()` |
| `layout`／`drawing` | `state`、`set(property, value)`、`move({x,y})`、`order(index)`（Flex/Grid）／`state`、`undo()`、`clear()` |
| `layout.canvas` | `state`、`mode("page" \| "wireframe")`、`select(id)`、`enter(id \| null)`、`importElement(target)`、`place(kind, rect, text)`、`edit(id, {rect,text,comment})`、`reparent(id, parent, before?)`、`drop(id, rect, parent?)`、`remove(id)` |
| `feedback` | `active`、`list()`、`get(id)`、`add(target, text)`、`format()` |
| `images` | `items`、`result`、`active`、`open(id)` |
| 批注 | `id`、`state`（显示编号、正文、素材、样式和定位）、`editor`、`open()`（返回编辑器）、`update(text)`、`remove()` |
| 评论编辑器 | `state`（未保存的正文、素材、样式和当前选中项）、`activeImage`、`setComment(text)`、`openImage(resourceId)`、`save()`、`cancel()` |
| 图片编辑器 | `state`（工具、图形、文字输入、拖动预览、撤销状态等）、`setTool(tool)`、`move(index, {dx, dy})`、`undo()`、`redo()`、`save()`、`cancel()` |

```js
const { images } = window.annotation
const screenshot = images.items.at(-1)
const image = images.active ?? (screenshot && images.open(screenshot.id))
if (image?.state.loaded && image.state.marks.length) image.move(0, { dx: 20, dy: 0 })
```

目标接受唯一 CSS 选择器或视口坐标 `{x,y}`。选择器可用 ` >>> ` 进入开放 Shadow DOM，或用 ` ::frame ` 进入同源 iframe。恢复时找不到元素或证据冲突会分别返回 `missing`、`ambiguous`，不会对不确定的元素应用预览。图片图形索引取自当前 `marks`，距离单位为原图像素。未找到批注或未打开编辑器时，查找返回 `null`。删除批注、关闭编辑器、切换页面地址或结束会话后，对对应旧句柄的调用会抛错。`window.annotation.subscribe(listener)` 返回取消订阅函数；收到 `images` 时可重新读取 `images.result`，收到 `workspace` 时可重新读取批注快照。文件列表只返回元数据；截图、发送和保存至素材库通过扩展 UI 执行。

## 实现与验证

### Storybook 工作台

`npm run storybook` 启动 [LAN 设计工作台](http://localhost:6012/)。工作台提供设计系统状态比较、组件独立状态和 J1–J5 可操作用户旅程。`00-Guide` 解释选择方式、组件契约、场景地图及数据边界。打开页面默认手动操作；显式选择“运行场景脚本”并重新挂载后才执行交互脚本。

每个 Story 的状态由当前挂载实例持有，重新挂载可重置。目录、素材编辑、代理回复与原生图片编辑器使用内存 fixture，不访问真实服务、剪贴板、存储或扩展权限。

```sh
npm run storybook:test
npm run storybook:verify
npm run storybook:build
```

`storybook:test` 包含交互与严格无障碍检查。`storybook:verify` 要求 6012 工作台已启动，使用独立 Chromium 验证真实点击、目录恢复、冲突续写及原生图片编辑状态。默认关闭 HMR，手动刷新加载修改；配置或依赖变更需要重启。

工作台已安装 [Storyfeedback](https://github.com/aigotowork/storyfeedback) 0.1.2。在顶部工具栏点击 **Collections** 新建评审集合，用 **Add to collection** 加入当前 Story；集合画布支持并排查看、元素评论和附件。评审数据保存在 `.storybook/collections/`，提交评审时一起提交 JSON 和其中的 `assets/`。存储和反馈 API 需要 Storybook 开发服务器，静态构建不提供写入服务。代理可读取 `http://127.0.0.1:6012/storyfeedback/usage`；本地 CLI 示例：`npx storyfeedback list '{}' --url http://127.0.0.1:6012`。该依赖按 PolyForm Noncommercial 1.0.0 授权。

静态构建输出到 `.cache/storybook/`，由 Git 忽略，可随时删除并通过 `storybook:build` 重建；`storybook:qa-shots` 会先构建，再读取该目录截图。日常开发使用上述 dev 命令，不依赖静态产物。


页面反馈的复制、保存、发送、离线同步和代理协作见 [反馈交付体系](docs/feedback-delivery.md)。Storybook 仅用于开发和验证 Annotation All 自身的组件、流程和用户旅程；Storyfeedback 是额外安装的 Storybook 评审插件，不是 Annotation All 对外提供的运行时能力。

- `domain/` 定义资源地址、收纳树、关系图、类型契约和标记布局；`application/` 负责页面会话、资源树发布和导出。
- `background.js` 在明确的标签页和文档上注入脚本并处理截屏与存储。`page-api.js` 连接 `infrastructure/document-objects.js` 的对象传输层；`annotator.js` 和 `image-editor.js` 中对象类的公开原型就是可执行契约。方法、读取属性及返回的对象引用由传输层统一生成页面句柄。
- `ui/` 包含 React 素材库、共用目录组件和设置页。TanStack Query 缓存当前连接的目录、子项及目标摘要；编辑会话保留自己的草稿和观察版本。
- `extension/annotator.js` 与 `extension/image-editor.js` 负责页面选取、标记和图片编辑。标注层把素材选择器挂载在自己的 Shadow DOM 中。
- `extension/application/library-contract.js` 定义对象方法，`library-client.js` 装配 SDK。`extension/infrastructure/` 提供扩展消息、HTTP、IndexedDB 和反馈输出适配器。
- `extension/ui-build/` 由构建生成，React 及查询依赖随扩展本地分发。

```sh
npm test
npm exec -- playwright install chromium
npm run test:browser
```

`test:browser` 在临时 Chromium 配置和 SQLite 中验证回复丢失后重放、在线直达网页、离线保存后同步，以及网页修改拉回和并发冲突保护。`test` 覆盖资源模型、同步协议、附件内容校验和服务契约。


## 源码与许可

远端仓库为 [aigotowork/annotation-all](https://github.com/aigotowork/annotation-all)。本目录独立管理 Git、依赖和构建。
