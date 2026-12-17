<div align="center">
  <img src="brand/logo/logo-wordmark-dark.svg" width="320" alt="Annotation All" />
  <h1>把网页反馈，交给你的 Agent。</h1>
  <p><strong>Web feedback, handed to your agent.</strong></p>
  <p>
    <img alt="Chrome MV3" src="https://img.shields.io/badge/Chrome-MV3-3c82f7?style=flat-square" />
    <img alt="Node 24+" src="https://img.shields.io/badge/Node-24%2B-282a2e?style=flat-square" />
    <img alt="Local-First SQLite" src="https://img.shields.io/badge/Local--First-SQLite-282a2e?style=flat-square" />
    <img alt="Agent-Native" src="https://img.shields.io/badge/Agent--Native-Zero--Pollution-282a2e?style=flat-square" />
  </p>
  <p>面向 AI Coding 时代的 Web 视觉反馈与 Agent 验证闭环基础设施：采集真实 DOM/React 证据，通过零污染自托管指南与双向协议驱动 OpenCode 或任意外部 Agent 修复并上传验证截图，在控制中心统一验收。</p>
  <p><a href="https://github.com/aigotowork/annotation-all">GitHub</a> · <a href="docs/QUICKSTART.md">快速开始</a> · <a href="docs/ARCHITECTURE.md">架构设计</a> · <a href="README.en.md">English</a></p>
  <a href="https://annotation-all.aigotowork.work/#promo"><img src="assets/video/poster.jpg" width="960" alt="观看 30 秒 Annotation All 产品介绍" /></a>
</div>

## 核心能力

| 能力 | 你可以完成什么 |
| --- | --- |
| **高保真元素与 React 证据** | 跨页点选 DOM / 开放 Shadow DOM / 同源 iframe，保留组件路径、开发源码位置、样式/布局/线框草稿与编号截图 |
| **零污染双向 Agent 协作** | 页面侧 `window.annotation`（含 `setPaused(true)` 防遮挡）；服务端半结构化 Prompt + 自托管 `/api/v1/agent/guides`，无需安装全局 Skill |
| **自动路由与跨平台任务包** | 按 `window.appinfo` 脱离端口自动派发给 OpenCode，或一键复制「Agent 任务包」给 Claude Code / Cursor / Codex 并回写平台 |
| **Before / After 验收闭环** | 服务端 SQLite 唯一真相源状态机，Agent 上传修复后验证截图并逐条回复，人类在控制中心并排对比验收或发起新一轮 |
| **一键 CLI 与离线优先** | `annotation-all start / doctor / init / bind / guides` 零摩擦接入；IndexedDB 离线编辑、幂等同步与冲突保留 |

## 3 分钟快速开始

需要 **Node.js 24+**：

```sh
git clone [https://github.com/aigotowork/annotation-all.git](https://github.com/aigotowork/annotation-all.git)
cd annotation-all
npm ci
npm run build
node bin/annotation-all.mjs start --host 0.0.0.0 --port 4400
```

1. Chrome 打开 `chrome://extensions`（开发者模式）加载 `extension/`；OpenCode 桌面端在浏览器扩展设置添加同一目录。
2. 打开控制中心 <http://127.0.0.1:4400/library/>（或局域网地址），运行 `node bin/annotation-all.mjs doctor` 体检。
3. 另开终端运行 `npm run example:react`，访问 <http://127.0.0.1:4397/> 标注并发送反馈。
4. 在控制中心 **应用与路由** 配对 OpenCode 并绑定应用（或直接点「复制 Agent 任务包」交给外部 Agent），等待 Agent 修复并上传验证截图后点击「确认已解决」。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [快速开始](docs/QUICKSTART.md) | 扩展安装、CLI 启动/体检、OpenCode 路由与外部任务包 |
| [架构设计](docs/ARCHITECTURE.md) | 双向 Agent 协作、零污染自托管指南与控制中心 |
| [反馈交付体系](docs/feedback-delivery.md) | 复制/保存/发送语义、任务状态机与多轮验收 |
| [服务契约](server/design.md) | HTTP 接口、验证截图协议、幂等性与 SQLite 存储 |
| [统一目标与证据契约](docs/contracts/target-evidence-contract.md) | 面向 DOM / React / 未来 Canvas 场景的统一协议 |
| [贡献指南](CONTRIBUTING.md) · [安全说明](SECURITY.md) | 测试、Storybook、本地信任边界与漏洞上报 |
