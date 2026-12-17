# Chrome Web Store 权限与隐私审核说明

> 本文档用于 Chrome Web Store 上架审核与安全审计，说明 `extension/manifest.json` 中每一项权限的最小必要边界与本地优先隐私保证。

## 1. 权限清单与最小化理由

| 权限 | 用途 | 约束与边界 |
| --- | --- | --- |
| `scripting` | 仅在用户点击扩展图标、按下快捷键（`Cmd/Ctrl+Shift+Y`）或显式加入「网站自动注入」白名单的页面上注入标注覆盖层 | 默认**关闭**自动注入；白名单精确匹配完整源（`scheme + host + port`），拒绝通配符 |
| `storage` | 保存用户设置（服务器地址/端口、发送范围开关、自动注入白名单） | 仅使用 `chrome.storage.local`（`TRUSTED_CONTEXTS`），绝不上传云端 |
| `alarms` | 周期性唤醒 Service Worker 将离线 IndexedDB 变更同步到用户自托管的本机/局域网控制中心 | 仅在用户主动配置并启动控制中心时同步；离线时完全本地运行 |
| `<all_urls>`（`host_permissions`） | 1. 允许用户在任意开发/预发/线上网页上触发标注；2. 调用 `chrome.tabs.captureVisibleTab` 生成带编号的页面截图；3. 与用户配置的本机/局域网控制中心通信 | 仅在用户主动触发或显式白名单匹配时注入脚本；绝不采集未标注页面的任何数据 |

## 2. 数据与隐私边界

- **零云端遥测**：Annotation All 不连接任何第三方云服务，不收集分析/追踪数据，不需要注册账号。
- **离线优先与本地存储**：草稿与附件保存在浏览器本地 IndexedDB；同步后保存在用户自己运行的本机/局域网 SQLite 数据库中。
- **显式授权裁剪**：发送反馈时，用户可通过 `includeImages` 与 `includeReact` 显式控制是否包含截图/附件与 React 运行时诊断。
- **单向信任边界**：Agent 仅通过每轮签发的 12 位能力链接读取已冻结快照与授权附件，无法访问浏览器 Cookie、Storage 或未提交草稿。
