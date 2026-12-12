# Annotation All Server · V1 契约

## 对象与边界

v0.1.1 起，服务分配的根编号小于 2⁵²。插件没有预留号段时，在 2⁵² 到 2⁵³−1 内使用由副本 ID 映射的 65536 个连续编号，计数器与草稿同事务持久化。同步时校验副本区间、已发行记录和版本戳；如遇冲突，保留本地副本，不覆盖已有记录。同步此类离线编号需要 v0.1.1 或更高版本的服务。

`ResourceAddress { rootId, localPath }` 继续作为值对象。一个已发布根及其 `owns` 子树构成一个聚合；地址是子节点在聚合内的身份，不为节点另建全局 ID。现有 `Resource` 校验类型和关系，`ResourceTree` 修改树，`ResourceGraph` 解析引用、反向批注和导出。页面会话经 `PageResources` 转成聚合快照。`ResourceLibrary` 继续协调这些对象与事务；这版不另写一个同义的根对象或在 HTTP 层重写领域规则。

根保存 `{rootId, header, stamp, updatedAt}` 和完整 `Resource {kind, data, lastChild, relations}` 快照。`stamp` 是不透明的根级并发令牌。根与子地址分别从 `100` 和 `1` 起分配；地址即目录身份。跨根移动由应用服务在同一事务中提交两个根，重写子树内部地址，子树外引用保留原有地址。

服务是一个绑定 `127.0.0.1` 的单工作区。SQLite 保存共享状态；插件的 IndexedDB 保存离线副本及尚未同步的变更。素材库使用本机回环地址，代理协作接口需要独立的 Bearer 令牌。扩展后台校验发起内部操作的消息来源。

## 对象 SDK 与 transport

素材库和标注层通过 `connectLibrary(transport)` 调用对象方法。扩展消息只传可序列化的数据；后台校验来源和权限，再调用 IndexedDB 中的库，后台同步使用 HTTP transport。 [`library-contract.js`](../extension/application/library-contract.js) 声明方法归属、参数、写入标记和线上操作名；SDK 据此装配方法，服务端据此校验并分发给 `ResourceLibrary`。领域校验和事务由应用层和仓储负责。

```js
const library = connectLibrary(transport);
const roots = await library.search({ text: "反馈" });
const source = await library.resource(sourceAddress).open();
const destination = await library.resource(roots[0].address).open();
if (source.state === "available" && destination.state === "available") {
  const moved = await source.moveTo(destination);
  const graph = await moved.export();
}
```

`resource(address)` 创建地址句柄，`open()` 取得含 `snapshot` 的版本化对象，缺失时返回 `state: "missing"`。`save`、`addComment`、`moveTo`、`promote` 使用已观察的版本并返回新对象；原对象仍代表旧地址和旧版本。`moveTo` 只接受同一 SDK 连接的版本化目标。素材编辑草稿用 `draft(key)`。一份 UI 会话固定到它连接时的素材库设置；设置变化后，后台拒绝旧会话发起的请求，避免旧草稿进入另一套库。SDK 错误保留 `code`；传输中断后无法确认写入时为 `WRITE_OUTCOME_UNKNOWN`，不自动换新键再提交。

## HTTP transport

`GET /library/` 提供与扩展共用的 HTML 和 React 构建产物。普通网页直接用同源 HTTP transport 连接服务；扩展素材库经过消息连接。网页只在浏览器中保存该来源的待确认写入意图，素材与编辑草稿由 SQLite 保存。

`POST /api/v1/library`，JSON `{ "operation": "open", "args": [{ "rootId": "...", "localPath": [] }] }`；使用 `127.0.0.1` 和实际监听端口，并发送 `Content-Type: application/json`。服务不开放跨源访问。同一条路由承载显式允许的业务操作，参数顺序与 `ResourceLibrary` 一致。响应为 `{ "value": ... }` 或 `{ "error": { "code": "...", "message": "..." } }`。

| 操作 | 参数 | `value` |
| --- | --- | --- |
| `search` | `[{text?, kind?}]` 或 `[]` | 已发布根摘要，按更新时间排序；V1 完整列表 |
| `browse`, `open` | `[address]` | `state: "available"` 的浏览结果及根 `stamp`；`open` 另含资源视图、目标与反向批注；也可返回 `state: "missing"` |
| `publish` | `[resource, draftKey?]` | 新地址、摘要和 `stamp` |
| `replicaIdentity` | `["numeric"]` | 持久化的库标识；更换服务端口但使用同一数据库时保持不变 |
| `reserveRootNumbers` | `[replicaId]` | 为该离线副本保留连续根 ID，返回 `{first, last}`（含两端）。 |
| `replicaState` | `[]` | `{roots: [{row, resource}], latestPage}`，同一事务中的库快照 |
| `applyReplicaChange` | `[{replicaId, roots: [{rootId, base?, stamp?, resource}], latestPage?}]` | 校验基准版本和新根号段后原子提交。`resource: null` 表示删除，不携带 `stamp`。成功返回 `null`。 |
| `save` | `[address, resourceView, stamp]` | 原地址、摘要和新 `stamp`；普通编辑保留原子树 |
| `format` | `[address]` | 返回素材 Markdown，链接使用当前素材库的绝对回环地址。 |
| `previewSubmission` | `[address, stamp, {images, react}]` | `{markdown, attachments: [{name, size}], feedback: [{id, address}]}`，大小单位为字节。 |
| `submit` | `[address, stamp, {images, react}]` | 当前版本的交付回执 `{id, stamp, createdAt, replies}`。 |
| `delivery` | `[address, stamp]` | 当前版本的交付回执（包含最新回复）；未提交为 `null`。 |

| `addComment` | `[owner, resource, stamp, draftKey?]` | 新评论地址、摘要和 `stamp`，评论必须批注 owner |
| `move` | `[source, destination, stamp, ownerStamp]` | 移动后的地址、摘要和 `stamp` |
| `promote`, `remove` | `[address, stamp]` | 提升后摘要及 `stamp`；删除成功为 `null` |
| `export`, `latestPage` | `[address]`、`[]` | `{entry, resources, missing}`；无最近页面时 `latestPage` 为 `null` |
| `loadDraft`, `saveDraft` | `[key]`、`[key, value]` | 草稿或 `null`；保存返回 `null` |

`GET /api/v1/library/resources/100.1` 按完整素材地址读取 `{value}`，与对象 SDK 的 `resource(address).open()` 使用同一视图。带附件扩展名（如 `/api/v1/library/resources/100.1.png`）直接返回图片字节或文件下载。Markdown 保留根素材的 API 入口，附件直接链接内容，已展开的定位和其他字段不重复链接子素材。

`dom-element` 的 `data.details` 保存 class、属性、内联样式、计算样式与常用 DOM property 快照，`data.diagnostic` 保存 React props/state/hooks；两者属于目标自身，不分配子资源地址，`format` 不展开它们。代理可按目标地址 `open` 或在 `get_submission` 的 `resources` 中读取；取消发送 React 诊断时，提交快照省略 `diagnostic`，本地保存内容保留。`react` 只控制目标上的诊断字段。所有图片与文件（包括 JSON）只受 `images` 控制，文件名、MIME 类型及附加元数据均不能改变分享范围。

扩展后台在 IndexedDB 持有一份跨网页草稿，通过扩展内部消息按发送网页地址读取或更新各页内容。草稿创建时消费预留号段取得稳定根编号，写入时预留稳定子地址；根始终为 `page-feedback`。更新校验对应页面版本，提交另校验已观察的跨页版本，拒绝悄悄加入新内容。页面 API 的 `formatPageDraft` 从草稿及已发布引用的完整图只读投影 Markdown；工具栏「复制反馈」（`copyPageDraft`）则在不轮换草稿的前提下将当前草稿快照发布并同步到本机 SQLite 服务，再返回带 `127.0.0.1` 资源与附件链接的 Markdown，若服务不可达或同步未完成则明确报错。保存和发送在发布事务中轮换到新编号的空草稿，并按持久化的统一发送策略（`includeImages`、`includeReact`、`autoSubmit`、`confirmBeforeSend`）决定是否直接发送及包含的附件范围。发布与同步队列在同一事务写入。跨页根保存页面列表，其直属批注和截图通过页面索引归组。扩展草稿消息不作为 HTTP 操作开放；SQLite 接收已发布的根。

草稿为工作区共享设置；当前界面采用原有的地址及编辑用途作为键。`ResourceView` 中的 `owns` 只给 `localId`，导出时子项作为独立列表条目。写操作需要 `Idempotency-Key`（1–128 个字母、数字、`_` 或 `-`）。扩展在发起写入前把一次写入意图和键持久化到当前库；同一意图的 transport 重试沿用同一个键，服务器成功后再清除意图。连接中断时，界面显示待确认操作；用户确认后使用原键重放并接收服务器回执，不生成第二个资源。服务器的回执与修改在同一 SQLite 事务提交，改变请求字节则返回 `409 IDEMPOTENCY_KEY_REUSED`。

错误：`400 BAD_REQUEST`（协议错误）、`404 RESOURCE_NOT_FOUND`（写入目标不存在）、`409 VERSION_CONFLICT`、`409 IDEMPOTENCY_KEY_REUSED`、`413 PAYLOAD_TOO_LARGE`、`422 INVALID_RESOURCE`（资源校验失败）、`500 INTERNAL_ERROR`。关系目标缺失与写入目标不存在是不同情况。

插件将一次操作修改的全部根、基准版本与稳定写入键作为队列条目，与本地资源及回执同事务提交。服务端统一推进根号序列；插件以同一写入键重试预留请求，并在本地写入事务中消费号段。服务器验证整个变更并保留插件已分配的地址与版本戳；回复丢失时用原键重放。同步按顺序发送有共同根的变更；冲突保留在队列，且不阻塞无关根。拉取快照时跳过仍有本地待提交变更的根。插件绑定首次连接的库标识。

## 持久化

SQLite 的 `roots` 保存聚合快照和摘要，`settings` 保存库标识、目录计数、最近页面与草稿，`receipts` 保存请求哈希和已提交响应。所有变更通过 `ResourceLibrary` 的仓储端口落库；请求级事务也包含回执。使用 Node.js 24+ 的 `node:sqlite`，启动和验证见 [README](../README.md#网页素材库与本机服务)。

图片和文件在 SQLite `binaries` 表中存为 BLOB，在 IndexedDB 中存为字节数组。附件与所属记录在同一事务写入、替换或删除。JSON 同步、编辑和自包含导出使用 `mimeType` 与 Base64 `content`；原图使用 `original: {mimeType, content}`。带扩展名的资源地址直接返回二进制。请求上限 32 MiB。

## React 查询与编辑边界

`search` 的根条目包含 `stamp`、`updatedAt`，用于版本标记与日期展示。`open` 页面反馈时，直接子批注条目附带 `body` 和可用的 `replies`，不额外载入附件到目录。

React 素材库和网页内选择器共用 `Catalog`。每个素材库页面或标注会话有独立的 [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/overview) 缓存；查询键按筛选条件或完整地址区分，缓存对象只包含目录和关系目标的纯数据摘要。写入成功后使目录查询失效。打开编辑器独立读取服务端快照；保存和移动使用观察版本，不从查询缓存替换编辑前提。

当前采用按地址浏览和服务端关系查询。[TanStack DB](https://tanstack.com/db/latest/docs/collections/query-collection) 的本地集合与响应式连接查询没有对应的消费场景；增加一份客户端关系库会重复 `ResourceGraph` 的职责。详情、反向批注和导出从素材库取得，跨根写入和并发检查仍由服务端处理。

## 验收

- 网页入口能发布、重开、编辑和导出素材；扩展结束批注后留在当前网页，点击「打开素材库」进入已保存的详情，离线可查看本地版本并自动补传。
- 离线转换保留已存记录的正文、引用与附件；丢失响应不会重复建档；网页修改可拉回，两端冲突时保留双方且独立变更继续同步。
- 重启服务保留资源及回执，重复请求不能覆盖新内容；失败的跨根操作不能写入半棵树。
- 本地资源库回归测试继续通过；HTTP 验证覆盖类型校验、两根移动和重放。
## 代理协作

已发布的根 `annotation` 或 `page-feedback` 通过 `const observation = await library.resource(address).open()` 取得。`observation.previewSubmission({images, react})` 只读投影，与 `observation.submit({images, react})` 使用同一冻结逻辑，不写入附件、事件或提交。两个开关都是必填布尔值。无反馈 ID 的批注在快照内按地址生成可回复 ID，不修改原素材。`observation.delivery()` 的回执表示服务已持久化并可供 MCP 读取，不代表代理已读。回复只关联该根该版本的提交，修改后需重新打开，旧观察对象返回 `VERSION_CONFLICT`。

扩展素材库先完成同步并检查该根没有待同步变更，再向服务请求以上操作。未配置 `ANNOTATION_AGENT_TOKEN` 时直接提交报 `503 AGENT_NOT_CONFIGURED`。直接提交使用 HTTP 写入键，另在事务内按根和版本去重（含已同步的草稿提交）；相同范围重试返回已有回执，不重复生成事件，范围不同返回 `VERSION_CONFLICT`。连接中断可通过 `delivery()` 核对或按原范围重试，无需加入本地发布队列。

发布资源与发送是不同的领域操作。发送固定根地址、资源版本和反馈 ID，并在 IndexedDB 的同一事务写入现有同步队列。服务器应用副本变更时在一个 SQLite 事务中校验提交所绑定的根版本、保存资源、存储代理能读取的冻结快照及内容寻址附件、创建事件和记录幂等回执。代理的视图沿自有关系生成，不遍历外部引用；未授权的附件不进入快照。图像附件只有当次授权的成品，不包含原始图片。代理回复引用提交、版本和反馈 ID，不会通过旧地址重新定位。

- MCP `/mcp`：Bearer 身份验证、无状态 JSON 响应。`list_submissions({after})` 使用事件序号翻页；`get_submission({id})` 获取提交、证据清单和回复；`read_attachment({id,hash})` 返回授权内容与 base64；`reply_to_feedback({id,stamp,feedbackId,body,requestId})` 同一提交中按请求 ID 去重。
- SSE `/api/v1/events`：Bearer 身份验证，使用 `Last-Event-ID` 恢复，事件类型有 `submission.created` 和 `feedback.replied`。
- Webhook：投递同一序列，成功响应后更新持久游标；未确认的事件可能重复投递，接收方按 `Idempotency-Key` 去重。
