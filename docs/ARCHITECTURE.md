# 架构设计

Annotation All v0.2.0 是 Chrome Manifest V3 扩展与单工作区本机服务的组合。页面采集、资源模型、离线同步和代理交付有明确边界。

## 系统全景

```mermaid
flowchart LR
  P[真实网页 / React / 同源 iframe] --> O[MV3 注入覆盖层\nShadow DOM]
  API[window.annotation\n会话对象句柄] <--> O
  O --> B[扩展后台\n消息来源校验]
  B <--> I[(IndexedDB\n草稿 / 附件 / 离线资源 / 待同步队列)]
  I <-->|HTTP / 幂等键 / 版本戳| S[Node.js 24+\n127.0.0.1:4400]
  S <--> Q[(SQLite\n资源 / BLOB / 回执 / 提交快照)]
  L[React 网页素材库] <--> S
  A[用户配置的 Agent] <-->|MCP / Bearer| S
  S --> E[SSE / 可选 Webhook]
  E --> A
```

## 扩展：采集与隔离

扩展使用 `alarms`、`scripting`、`storage`，在清单中声明 `<all_urls>` 供 `captureVisibleTab` 使用；自动启动仍按网站列表精确匹配。后台在指定标签页和文档注入脚本，并处理截图、存储与内部消息来源验证。批注 UI 在 Shadow DOM 中呈现，覆盖层不改写网页源文件。

点选 DOM 元素生成目标资源；一个评论可关联多个目标。开放 Shadow DOM 与同源 iframe 可向内选择；跨源 iframe 和 canvas 以外层元素为目标。样式面板临时预览文字、颜色、尺寸、间距、Flex/Grid；取消、删除或退出撤销预览。布局草稿保留父子层级与容器局部坐标，线框模式使用同一份草稿。

## 资源图与地址 `[100.1.1]`

```mermaid
graph TD
  R["[100] page-feedback"] -->|owns| C["[100.1] comment"]
  C -->|owns| F["[100.1.1] file"]
  R -->|owns| T["[100.2] dom-element"]
  C -->|annotates| T
  C -. references .-> X["[101] 已发布资源"]
```

这是示意树，实际编号依创建顺序分配。`ResourceAddress {rootId, localPath}` 是值对象，根编号从 `100` 起、子编号从 `1` 起。一个根与其 `owns` 子树构成聚合。`ResourceTree` 修改树；`ResourceGraph` 解析引用、反向批注和导出。改名与同树排序保持地址；跨归属移动或独立发布会分配新地址，旧引用可能缺失。导出包含入口、可达资源和缺失地址。

DOM 目标的 `component`、`diagnostic`、`details` 属于同一目标，不因 props/state 或 CSS 诊断另建子资源。React 来源依赖开发元数据；Markdown 默认显示定位与组件摘要，不展开完整诊断。

## IndexedDB：离线事务与号段

首次连接本机服务取得库标识，并为副本预留连续根号段。创建跨页草稿时消费编号，草稿从一开始即有正式数字地址；发布和复制保留该地址。未连接过服务或号段耗尽时，插件自动分配离线编号，重连同步保留原地址。

```mermaid
sequenceDiagram
  participant UI as 扩展 UI
  participant IDB as IndexedDB
  participant S as 本机服务
  participant DB as SQLite
  UI->>IDB: 发布资源 + 同步意图 + 稳定幂等键（同一事务）
  IDB->>S: 排队提交（base / stamp / key）
  S->>DB: 校验版本、写资源与回执（同一事务）
  DB-->>S: 提交确认
  S-->>IDB: 回执
  Note over IDB,S: 回复丢失时沿用原键重放
  IDB->>IDB: 确认后清除待同步意图
```

共同根的写入按序同步，版本冲突保留双方并留在队列，不阻塞无关根。拉取快照时跳过仍有本地待提交变更的根。不能因响应丢失而换新键创建第二次写入；`WRITE_OUTCOME_UNKNOWN` 需要按原意图确认/重放。

## 本机 Node + SQLite

服务默认仅监听 `127.0.0.1:4400`。Node.js 24+ 的 `node:sqlite` 保存资源聚合、摘要、库标识、版本戳、附件 BLOB、提交快照、事件与幂等回执。附件与所属记录同事务更新；请求上限为 32 MiB。普通素材库 HTTP 不开放跨源访问。

`GET /library/` 提供 React 素材库；`POST /api/v1/library` 承载显式业务操作；`GET /api/v1/library/resources/100.1` 返回资源视图，带文件扩展名时返回附件字节。根级 `stamp` 是不透明并发令牌，写入使用已观察版本。跨根移动在一个事务内提交双方，不留半棵树。

扩展和网页复用对象 SDK 与 React 界面，TanStack Query 只缓存目录和目标摘要。编辑会话持有自己的草稿与观察版本，不能用查询缓存替换编辑前提。

## `window.annotation` 页面 API

开启扩展后，当前文档获得跨环境对象句柄。使用 `Object.keys(handle)` 发现公开成员，读取 `state` 得到快照。

```js
const api = window.annotation;
if (!api) throw new Error('请先在当前页面启用 Annotation All');
console.log(api.session.state);
console.log(Object.keys(api.feedback));
const markdown = await api.feedback.format();
console.log(markdown);
await api.session.flush();
```

| 对象 | 公开能力 |
| --- | --- |
| `session` | `state`、`flush()` |
| `toolbar` / `settings` | 暂停、画笔、结构、布局开关；标记可见性、autoSubmit |
| `selection` / `structure` | 选择目标、聚焦组件、深度、返回完整路径、发起批注 |
| `layout` / `drawing` | 样式属性、移动、排序；撤销与清空笔迹 |
| `layout.canvas` | page/wireframe 模式、导入元素、放置、编辑、换父级、移除 |
| `feedback` | `active`、`list()`、`get(id)`、`add(target,text)`、`format()` |
| `images` | `items`、`result`、`active`、`open(id)` |

```js
const api = window.annotation;
const comment = api.feedback.add('button.primary', '请检查按钮间距');
// 选择器应唯一；也支持视口坐标 {x, y}
console.log(comment.state);
const unsubscribe = api.subscribe((event) => console.log(event));
// 完成观察后：unsubscribe();
```

选择器用 ` >>> ` 进入开放 Shadow DOM，用 ` ::frame ` 进入同源 iframe。恢复失败返回 `missing` 或 `ambiguous`，不会给不确定元素应用预览。删除批注、关闭编辑器、切换地址或结束会话后，相应旧句柄调用会抛错，应重新读取。文件列表只含元数据；截图、发送、保存到素材库通过扩展 UI 执行。

## 代理交付边界

发送在固定版本上创建提交快照。MCP 沿快照自有关系读取，不遍历外部引用，不读取未发送草稿。授权图片是当次成品，不包含原始图片；取消 React 诊断只影响提交，本地仍保留。SSE 与 Webhook 负责通知，Agent 的运行、连接和处理由用户配置。

详见 [MCP Agent 指南](MCP-AGENT-GUIDE.md)。来源：上游 `README.md`、`design.md`、`server/design.md`、`docs/feedback-delivery.md`；事实口径以 v0.1.0 为准。
