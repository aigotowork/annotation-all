# 3 分钟快速开始

Annotation All v0.2.0 · 从页面批注到结构化交付。以下时间指完成依赖安装后的操作路径；首次下载与构建耗时取决于环境。

直接[下载插件 ZIP](https://github.com/aigotowork/annotation-all/releases/download/v0.2.0/annotation-all-chrome-v0.2.0.zip)，解压到固定目录，按下方 Chrome 或 OpenCode 说明选择包含 `manifest.json` 的文件夹即可。无需先构建或启动服务。

## 0. 可选：从源码构建

从源码构建或运行本机服务才需要 Node.js 24+、npm，以及支持本地扩展的 Chrome / OpenCode 桌面端。所有 npm 命令在 Annotation All 源码仓库根目录执行。

```sh
git clone --branch v0.2.0 https://github.com/aigotowork/annotation-all.git
cd annotation-all
npm ci
npm run build
```

## 1. Chrome：加载本地扩展

1. 打开 `chrome://extensions`，开启「开发者模式」。
2. 选择「加载已解压的扩展程序」，选取仓库内的 `extension/`。
3. 打开普通网页，点击 Annotation All 图标，或使用浏览器分配给此扩展的快捷键。Chrome 可在 `chrome://extensions/shortcuts` 查看与修改快捷键（默认 `Cmd/Ctrl + Shift + Y`）。
4. 点选元素、填写评论；继续点选其他元素可把多个目标加入同一评论。

自动注入默认关闭。在扩展选项的「网站自动注入」添加网站根地址，例如 http://127.0.0.1:6012。已打开和新加载的顶层网页仅在协议、主机、端口都匹配时自动显示标注栏。直接点击「可见区域截图」或「选区截图」即可将图片加入反馈。移除网站后刷新页面即可退出。

更新：执行 `npm run build` 后，在扩展管理页重新加载，再刷新标注页面。开发时可用 `npm run dev` 自动构建；安装中的扩展仍需按宿主流程更新。

## 2. OpenCode 桌面端：安装文件夹快照

在浏览器设置的扩展管理中选择添加本地文件夹，选取同一个 `extension/`。OpenCode 安装的是文件夹快照。更新后再次选择原安装文件夹，确认替换，以保留扩展 ID 和既有素材。刷新网页或重启本机服务不会更新插件。

## 3. 启动本机 SQLite 素材库

在第二个终端、同一仓库根目录运行：

```sh
export ANNOTATION_DB="$HOME/.local/state/annotation-all/annotation-all-library.sqlite"
# 如需 Agent 协作，启动前设置自己的长随机令牌
export ANNOTATION_AGENT_TOKEN='replace-with-your-long-random-token'
npm run server
```

打开 <http://127.0.0.1:4400/library/>。服务使用 Node.js 内置 `node:sqlite`，默认仅监听回环地址。素材库本身无需代理令牌；MCP / SSE 要求 Bearer 令牌。端口可通过 `ANNOTATION_PORT` 调整，并须在扩展选项中同步设置，重新打开标注会话与素材库标签页。

插件首次启动即可离线采集、保存和复制本地 Markdown。需要同步时，请启动 v0.2.0 或更高版本的服务。

## 4. React 练习：给按钮带上组件证据

```sh
npm run example:react
```

打开 <http://127.0.0.1:4397/>。选中订单状态或操作按钮，打开「组件结构」：可查看 `OrdersPage → OrderTable → OrderRow → OrderStatus / OrderActions`，以及开发环境可采集的 `examples/react/orders.jsx` 行列来源。添加「请调整此按钮间距」评论，预览样式或布局，截取带编号的画面。

示例数据仅存在页面内存中，刷新恢复；开发服务器关闭 HMR，修改后手动刷新。生产构建会移除 React 开发元数据，练习源码定位请使用开发命令。静态 HTML 练习可用：

```sh
python3 -m http.server 4398 --bind 127.0.0.1 --directory examples
```

## 5. 选择交付方式

| 操作 | 结果 | 适合什么场景 |
| --- | --- | --- |
| 复制反馈 | 输出当前跨页草稿 Markdown，不发布、不发送 | PR、Issue、聊天、尚未接 MCP 的 Agent |
| 完成并保存批注 | 发布到本机素材库，可重开编辑 | 保留评审记录、组织资源关系 |
| 发送反馈 | 固定当前版本并排队交付 | 已配置 MCP 的 Agent 读取并回复 |

发送前核对页面和附件范围。图片与普通文件（包括 JSON）共用附件授权；DOM 目标的详细 React 诊断单独授权。已排队表示插件已保存，服务端接收后才会生成提交回执。

## 6. 验证离线与恢复同步

1. 服务在线时确认已初始化工作区，并保存一份有编号的反馈。
2. 停止本机服务，保留扩展启用。在普通页面继续编辑、截图、保存。没有预留号段时，插件自动分配离线编号。
3. 恢复 `npm run server`。等待后台重试或点击「立即同步」。
4. 打开素材库，检查正文、地址、截图和附件。重启服务再检查一次，确认 SQLite 持久化。
5. 可另在网页素材库和扩展离线副本编辑同一资源，验证冲突保留双方；独立记录仍可同步。不要把冲突当作自动覆盖的成功。

## 排查入口

- 无工具栏：确认扩展已加载，在普通可注入网页启用；浏览器内部页面可能限制扩展注入。
- 无源码位置：使用 React 开发示例；任意生产网站并不保证保留开发元数据。
- 无同步：核对端口、本机服务与工作区绑定；首次连接和补充号段需要服务。
- Agent 无提交：核对令牌、服务在线状态、是否选择「发送」，再调用 `list_submissions`。保存与复制不会自动授权代理读取。

下一步：[架构](ARCHITECTURE.md) · [MCP Agent 接入](MCP-AGENT-GUIDE.md) · [贡献](../CONTRIBUTING.md)
