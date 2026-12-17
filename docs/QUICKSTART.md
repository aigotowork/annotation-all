# 3 分钟快速开始

从安装扩展、启动本机控制中心到跑通 OpenCode 自动修复闭环。

## 1. 获取并安装扩展

**方式 A（直接安装）**：在 [Releases](https://github.com/aigotowork/annotation-all/releases/latest) 下载带 `chrome` 的 ZIP 并解压到固定目录。

**方式 B（从源码构建，需 Node.js 24+）**：

```sh
git clone [https://github.com/aigotowork/annotation-all.git](https://github.com/aigotowork/annotation-all.git)
cd annotation-all
npm ci
npm run build
```

- **Chrome**：打开 `chrome://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择 `extension/`（或解压目录）。
- **OpenCode 桌面端**：在浏览器设置的扩展管理中添加本地文件夹并选择 `extension/`；重新构建后再次选择该目录确认替换即可保留数据。

在普通网页点击扩展图标或按 `Cmd/Ctrl + Shift + Y` 打开标注栏。如需在特定开发站点自动启动，可在扩展选项的「网站自动注入」中添加完整源地址（如 `http://127.0.0.1:4397`）。

## 2. 启动本机控制中心服务

在仓库根目录启动 SQLite 持久化服务：

```sh
export ANNOTATION_DB="$HOME/.local/state/annotation-all/annotation-all-library.sqlite"
node bin/annotation-all.mjs start --host 0.0.0.0 --port 4400
# 全链路环境体检：
node bin/annotation-all.mjs doctor --url [http://127.0.0.1:4400](http://127.0.0.1:4400)
# 生成前端 window.appinfo 接入片段：
node bin/annotation-all.mjs init --app-id com.example.myapp --name "My App"
```

打开控制中心：[http://127.0.0.1:4400/library/](http://127.0.0.1:4400/library/)。

- 默认监听 `127.0.0.1:4400`，本机使用无需任何令牌或额外配置。
- 如需在局域网其他设备访问或连接远程 OpenCode，使用 `HOST=0.0.0.0 npm run server`。
- 更改端口可设置 `ANNOTATION_PORT`，并在扩展选项中同步修改。

## 3. 启动 React 练习页并标注

```sh
npm run example:react
```

打开 [http://127.0.0.1:4397/](http://127.0.0.1:4397/)，启动扩展：

1. 点选订单状态或操作按钮，输入修改意见，可顺手截图或预览样式/布局。
2. 打开「组件结构」可看到真实 React 组件路径与 `examples/react/orders.jsx` 源码位置。
3. 选择交付动作：
   - **复制反馈**：将当前草稿同步到本机服务并复制带附件链接的 Markdown（不结束当前草稿）。
   - **完成并保存批注**：发布到本机库并开启新草稿。
   - **发送反馈**：冻结当前版本快照并创建反馈任务，进入控制中心收件箱与 OpenCode 派发流程。

## 4. 接入 OpenCode 自动处理（可选）

1. 在业务页面加载前声明稳定身份（React 示例已内置示例身份）：

```js
window.appinfo = {
  schemaVersion: 1,
  appId: "com.example.myapp",
  displayName: "My App",
  projectId: "web", // 可选
};
```

2. 打开控制中心 `/library/`，进入 **应用与路由**：
   - 点击「连接本机 OpenCode」（同机自动调用 `opencode pair`，支持 `127.0.0.1` 直连；跨设备可粘贴 `opencode pair` 链接）。
   - 为 `appId` 绑定对应的 OpenCode 项目、仓库工作目录与主控 Agent，开启自动处理。
3. （可选）若希望 OpenCode 原生提供结构化 `annotation_*` 工具，可将 `opencode-plugin/` 路径加入 `opencode.json` 的 `plugins` 数组；**无需向 `~/.config/opencode/skills/` 安装任何全局 Skill**，派发 Prompt 与任务包均自带完整工作流并指向本机服务的 `/api/v1/agent/guides/*.md` 按需拉取。
4. 回到页面点击「发送反馈」。在控制中心 **反馈收件箱** 查看实时进度、一键跳进 OpenCode 会话，待状态变为 `review` 后查看逐条回复，点击「确认已解决」完成闭环，或填写补充要求继续下一轮。

> 若发送时页面尚未绑定路由，任务会显式显示为 `unbound`；在控制中心补绑应用后点击派发即可立即触发处理。

## 5. 常用排查

- **页面没有标注栏**：确认扩展已加载且当前不是浏览器内部页（`chrome://` 等受限页）。
- **没有 React 源码位置**：需在开发构建下运行（生产构建会移除 React 开发元数据）。
- **扩展无法同步**：核对本机服务是否运行、扩展选项端口与 `ANNOTATION_PORT` 是否一致。
- **任务停在 `unbound`**：检查页面是否正确声明了 `window.appinfo`，并在控制中心 **应用与路由** 中完成绑定后手动派发。
- **跨设备 OpenCode 无法回调**：确认服务以 `HOST=0.0.0.0` 启动，并在 **接入与诊断** 中使用本机局域网 IP 作为回调地址。

下一步：[架构设计](ARCHITECTURE.md) · [反馈交付体系](feedback-delivery.md) · [服务契约](../server/design.md)
