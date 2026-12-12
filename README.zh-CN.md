<div align="center">
  <img src="brand/logo/logo-wordmark-dark.svg" width="320" alt="Annotation All" />
  <h1>把网页反馈，交给你的 Agent。</h1>
  <p><strong>Web feedback, handed to your agent.</strong></p>
  <p>
    <img alt="Chrome MV3" src="https://img.shields.io/badge/Chrome-MV3-3c82f7?style=flat-square" />
    <img alt="Node 24+" src="https://img.shields.io/badge/Node-24%2B-282a2e?style=flat-square" />
    <img alt="Local-First SQLite" src="https://img.shields.io/badge/Local--First-SQLite-282a2e?style=flat-square" />
    <img alt="MCP Native" src="https://img.shields.io/badge/MCP-Native-282a2e?style=flat-square" />
  </p>
  <p>本机优先的网页与截图批注工具：将页面目标、评论、布局和组件证据组织成资源图，交给人或已连接的 AI Agent。</p>
  <p><a href="https://github.com/aigotowork/annotation-all">GitHub</a> · <a href="docs/QUICKSTART.md">快速开始</a> · <a href="docs/MCP-AGENT-GUIDE.md">MCP 接入</a> · <a href="README.en.md">English</a></p>
  <a href="https://annotation-all.aigotowork.work/#promo"><img src="assets/video/poster.jpg" width="960" alt="观看 30 秒 Annotation All 产品介绍" /></a>
</div>

## 从「哪个按钮？」到带证据的反馈

在真实网页上点选元素，评论即绑定目标。附上截图、样式预览、布局草稿与可采集的 React 诊断，再选择 **复制、保存或发送**。草稿在浏览器 IndexedDB 中保存，已发布素材同步到本机 SQLite；发送固定当时版本，让你配置的 MCP Agent 读取并在原线程回复。

## 3 分钟快速开始

需要 **Node.js 24+**。以下命令在源码仓库根目录执行，首次安装耗时取决于环境。

```sh
git clone --branch v0.2.0 https://github.com/aigotowork/annotation-all.git
cd annotation-all
npm ci
npm run build
```

1. Chrome 打开 `chrome://extensions`，开启开发者模式，加载 `extension/`。OpenCode 桌面端在浏览器扩展设置中添加同一文件夹。
2. 运行 `npm run server`，打开 <http://127.0.0.1:4400/library/>，让扩展首次连接并初始化工作区、预领编号。
3. 另一个终端运行 `npm run example:react`，打开 <http://127.0.0.1:4397/>；点击扩展，点选按钮并添加评论。
4. 复制 Markdown 到 Issue，或保存到素材库；要交给 Agent，先设置令牌与 MCP 客户端，再选择发送。

Chrome 更新后重新加载扩展；OpenCode 更新时重新选择原文件夹并确认替换，以保留扩展 ID 与素材。详见 [分场景快速开始](docs/QUICKSTART.md)。

## 核心能力

| 能力 | 你可以完成什么 |
| --- | --- |
| **元素级批注** | 一条评论关联多个页面目标，跨页草稿集中检查与交付 |
| **可寻址资源图** | 以 `[100.1.1]` 引用文件、评论与嵌套资源，沿拥有、引用、批注关系浏览 |
| **React / DOM 证据** | 保留组件路径、可用开发源码位置、props/state/hooks 及 DOM 现场快照 |
| **样式 / 布局 / 线框** | 预览页面样式，编辑真实元素和占位块，保留层级与局部坐标 |
| **截图与绘图** | 截图保留编号；支持画笔、文字、图形、移动、撤销与图片编辑 |
| **本机保存与 MCP 交付** | IndexedDB 离线副本、SQLite 资源库、冻结提交与 Agent 原线程回复 |

<img src="assets/images/agent-mcp-visual.jpg" width="960" alt="MCP 结构化交付品牌场景示意，非实时产品截图" />

开放 Shadow DOM 与同源 iframe 可向内选取；跨源 iframe、canvas 以内层目标不受支持。React 来源依赖页面开发元数据，生产网站不保证源码位置。样式预览不会改写源文件。

## 系统架构

```mermaid
flowchart LR
  P[页面 / React / 截图] --> X[Chrome MV3 扩展\nShadow DOM 覆盖层]
  API[window.annotation] <--> X
  X <--> I[(IndexedDB\n草稿 / 附件 / 同步队列)]
  I <-->|幂等重试 / 版本校验| S[Node.js 24+\n127.0.0.1:4400]
  L[React 素材库] <--> S
  S <--> D[(SQLite)]
  A[用户配置的 AI Agent] <-->|MCP / Bearer| S
  S -->|SSE / 可选 Webhook| A
```

## 让反馈有地址

```text
[100]        网页反馈根
├─ [100.1]   评论：「按钮间距需要调整」
│  └─ [100.1.1]  附件文件
└─ [100.2]   DOM 目标 ← 评论批注此目标
```

示意编号按实际创建顺序分配。正文可引用 `[100.1.1]`，图片可用像素点/矩形锚点，文件可用行范围。改名和同树排序不改变地址；迁移归属或独立发布会分配新地址，旧引用可能缺失。

## 接入你的 AI Agent

```sh
export ANNOTATION_AGENT_TOKEN='replace-with-your-long-random-token'
export ANNOTATION_DB="$HOME/.local/state/annotation-all/annotation-all-library.sqlite"
npm run server
```

将 MCP 客户端的 Streamable HTTP 地址设为 `http://127.0.0.1:4400/mcp`，请求头设为 `Authorization: Bearer <token>`。通用配置示意，具体字段按客户端版本映射：

```json
{
  "mcpServers": {
    "annotation-all": {
      "url": "http://127.0.0.1:4400/mcp",
      "headers": { "Authorization": "Bearer REPLACE_WITH_LOCAL_TOKEN" }
    }
  }
}
```

工具：`list_submissions` → `get_submission` → `read_attachment` → `reply_to_feedback`。SSE `GET /api/v1/events` 支持 `Last-Event-ID` 续传，可选 Webhook 按 `Idempotency-Key` 去重。参阅 [完整契约与联调](docs/MCP-AGENT-GUIDE.md)。

**交付语义：**复制输出 Markdown；保存发布到素材库；发送固定版本并排队。发送成功不等于 Agent 已处理。代理只读取已发送快照和获授权附件，不开放未发送草稿。

## 本地优先的实际边界

插件首次启动即可离线编辑、保存和复制本地 Markdown。同步离线编号请使用 v0.2.0 或更高版本的服务。队列和资源在同一 IndexedDB 事务写入，恢复连接后同步；冲突保留双方，不静默覆盖。本机服务默认仅绑定回环地址，产品无需云账号，不内置云同步、托管 Agent 或多人云工作区。

## 路线图

- [x] v0.1.0：网页/截图批注、跨页草稿、样式与布局反馈、React 诊断。
- [x] v0.1.0：可寻址资源图、IndexedDB 离线队列、本机 SQLite、MCP/SSE/Webhook。
- [ ] 社区讨论：根据可复现问题改进接入文档、目标恢复体验与同步可观测性。

待讨论项是文档建议方向，未承诺版本或交付日期；以仓库 Issue 与维护者决定为准。

## 文档与贡献

| 文档 | 内容 |
| --- | --- |
| [快速开始](docs/QUICKSTART.md) | Chrome、OpenCode、React 示例、离线同步 |
| [架构设计](docs/ARCHITECTURE.md) | 资源图、事务、页面 API、存储边界 |
| [MCP Agent 指南](docs/MCP-AGENT-GUIDE.md) | 认证、工具、SSE、Webhook、联调 |
| [贡献指南](CONTRIBUTING.md) | Node 24+、测试、Storybook、PR |
| [安全说明](SECURITY.md) | 本机信任边界、令牌、隐私与漏洞上报 |
| [可搜索文档门户](docs/docs-site/index.html) | 零构建静态文档 |

```sh
npm test
npm exec -- playwright install chromium
npm run test:browser
npm run storybook
```

欢迎提交 [Issue](https://github.com/aigotowork/annotation-all/issues) 与 [PR](https://github.com/aigotowork/annotation-all/pulls)。Storybook 是本项目开发工作台，Storyfeedback 是开发期评审依赖。许可请核对源码仓库实际许可文件；本文不推断商业方案。
