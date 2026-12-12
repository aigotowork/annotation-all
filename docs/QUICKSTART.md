# 3 分钟快速开始

Annotation All v0.1.0 · 从页面批注到结构化交付。以下时间指完成依赖安装后的操作路径；首次下载与构建耗时取决于环境。

## 0. 安装与构建

需要 Node.js 24+、npm，以及支持本地扩展的 Chrome / OpenCode 桌面端。所有 npm 命令在 Annotation All 源码仓库根目录执行。

```sh
git clone https://github.com/aigotowork/annotation-all.git
cd annotation-all
npm ci
npm run build
```

## 1. Chrome：加载本地扩展

1. 打开 `chrome://extensions`，开启「开发者模式」。
2. 选择「加载已解压的扩展程序」，选取仓库内的 `extension/`。
3. 打开普通网页，点击 Annotation All 图标。支持快捷键的宿主可使用 `Cmd/Ctrl + Shift + Y`。
4. 点选元素、填写评论；继续点选其他元素可把多个目标加入同一评论。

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

首次连接初始化本地工作区并预领根编号。先完成这一步，再验证离线采集。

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

发送确认面板中检查全部页面与附件。React 诊断 JSON 默认包含，可取消；图片按需授权。发送成功代表本地接受排队，后续同步和 Agent 处理分别完成。

## 6. 验证离线与恢复同步

1. 服务在线时确认已初始化工作区，并保存一份有编号的反馈。
2. 停止本机服务，保留扩展启用。在普通页面继续编辑、截图、保存。可用预留编号时，离线发布沿用正式地址；号段耗尽时保留草稿，等待重连。
3. 恢复 `npm run server`。等待后台重试或点击「立即同步」。
4. 打开素材库，检查正文、地址、截图和附件。重启服务再检查一次，确认 SQLite 持久化。
5. 可另在网页素材库和扩展离线副本编辑同一资源，验证冲突保留双方；独立记录仍可同步。不要把冲突当作自动覆盖的成功。

## 排查入口

- 无工具栏：确认扩展已加载，在普通可注入网页启用；浏览器内部页面可能限制扩展注入。
- 无源码位置：使用 React 开发示例；任意生产网站并不保证保留开发元数据。
- 无同步：核对端口、本机服务与工作区绑定；首次连接和补充号段需要服务。
- Agent 无提交：核对令牌、服务在线状态、是否选择「发送」，再调用 `list_submissions`。保存与复制不会自动授权代理读取。

下一步：[架构](ARCHITECTURE.md) · [MCP Agent 接入](MCP-AGENT-GUIDE.md) · [贡献](../CONTRIBUTING.md)
