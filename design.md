# Annotation All 资源模型

素材库发布和编号的单位是**根资源**。一个根拥有一棵资源树；任意类型的资源可以收纳其他资源。评论本身也是资源，包括网页评论、截图定位评论、附件说明和对其他评论的批注。

```ts
type Address = { rootId: string; localPath: string[] }
type Resource = { kind: string; data: object; lastChild: number; relations: Relation[] }
type Relation =
  | { kind: "owns"; localId: string; resource: Resource }
  | { kind: "references"; target: Address }
  | { kind: "annotates"; target: Address; anchor?: Anchor }
type Anchor =
  | { type: "image-point"; x: number; y: number }
  | { type: "image-rect"; x: number; y: number; width: number; height: number }
  | { type: "file-lines"; start: number; end: number }
type PublishedRoot = { rootId: string; resource: Resource }
// 展开形式：owns 仅保留 localId；子资源的地址由父地址加 localId 得到。
type ResourceView = Omit<Resource, "relations" | "lastChild"> & {
  relations: (Omit<Extract<Relation, { kind: "owns" }>, "resource"> | Exclude<Relation, { kind: "owns" }>)[]
}
type ResourceExport = { entry: Address; resources: (ResourceView & { address: Address })[]; missing: Address[] }
```

- 根 ID 由服务端从 `100` 开始分配；每个父节点从 `1` 开始分配子 ID。`localPath: []` 表示根；非空路径逐级在 `owns` 中查找。完整 ID 使用点连接，例如 `100.1.1`。`lastChild` 保留父节点已经分配过的最大编号，删除不回收。画面标记单独用于定位。
- `owns` 嵌入子资源、控制导航和级联删除。`references` 和 `annotates` 指向任意资源的当前内容，可以跨根、互引或缺失。`annotates` 只能由评论发出；定位由关系承载，并按目标类型校验。
- 发布反馈、导入文件、登记组件或发布独立批注会创建根。素材页上的「写批注」把新评论收纳在目标下。只有根出现在目录搜索中。正文 `[100.1.1]` 指向该实际地址，跨根引用使用同一语法。正文地址也参与图遍历。
- 重命名、编辑和调整顺序不改变地址。移动分配新收纳地址；「发布为独立素材」分配新根地址。同父级移动为空操作。子树内部的地址随迁移重写，子树外指向旧地址的引用仍指向原地址，可手工清理。
- 页面 API 的 `id` 是文档会话的编辑句柄。截图的画面摆位与批注目标位置分别记录；导出中的画面标记用完整资源地址指向评论。
- 页面对象契约由文档、批注、评论编辑器和图片编辑器的实际类声明。公开原型同时供扩展界面和网页句柄使用；对象传输只发现成员、传值和解析会话引用。批注和编辑器的生命周期结束时撤销对应引用；截图权限和持久化由扩展单独持有。

```mermaid
flowchart LR
  P["100 页面反馈"] --> C["100.1 网页评论"]
  P --> I["100.2 会话截图"]
  C --> D["100.1.1 DOM 元素"]
  C -.->|批注| D
  I --> A["100.2.1 图片定位评论"]
  A -.->|批注 · 像素点| I
  X["103 独立反馈"] -.->|引用| A
```

## 合同与持久化

- [`ResourceAddress`](extension/domain/resource-address.js) 定义路径值；[`Resource` 与资源树](extension/domain/resource.js) 定义关系和收纳；[`ResourceGraph`](extension/domain/resource-graph.js) 解析当前地址、反向批注与导出闭包；[类型注册表](extension/domain/resource-types.js) 组合[批注、附件和网页类型模块](extension/domain/resource-types/)，由各模块负责数据校验、摘要、预览和定位。React 组件由用户登记名称和来源；网页点选采集实际 DOM 元素。
- [`AnnotationAllSession`](extension/application/browser-session.js) 持有评论和截图；[`SharedPageDraft`](extension/application/shared-page-draft.js) 持有跨页草稿、版本和已分配的地址。读取或创建草稿时优先使用预留号段，无号段时分配副本离线编号；页面反馈始终是 `page-feedback` 根，不因评论数量改变类型或层级。评论、目标、附件和截图在草稿写入时通过 [`PageResources`](extension/application/page-resources.js) 预留子地址；复制和发布使用同一地址，删除不回收编号。内部临时句柄仅用于尚未写入确认的采集对象，用户可见的工作区、已确认的正文引用、复制和发布均使用完整数字地址。
- 工具栏显示当前根编号与页面数。「全部页面批注」列出所有有内容的页面、评论、目标与截图；保存与开启「发送前确认范围」后的发送都会核对完整跨页范围，其他页面在确认后变化会拒绝提交并要求重新核对；关闭确认时「发送反馈」按当前持久化策略直接提交。退出标注保留草稿，保存或发送成功后切换新编号；这些是不同的生命周期事件。草稿不进入已发布目录；身份分配与发布状态互相独立。
- 页面 API `feedback.format()` 保持只读格式化；未绑定服务时「复制反馈」可生成本地 Markdown；绑定后先将当前草稿快照上传同步到本机服务（不轮换草稿）再生成带完整资源 API 与附件链接的 Markdown，服务不可达时明确报错并保留草稿。复制按完整资源图解析已发布引用；只有实际不存在的地址才显示缺失。截图保存所属页面索引，跨页输出归到实际来源页面。
- [`ResourceLibrary`](extension/application/resource-library.js) 提供发布、编辑、收纳批注、移动、删除、浏览和导出。编辑使用 `open` 的展开视图；它保留已有子树，只允许通过专用操作改变归属。
- [`IndexedDbResourceRepository`](extension/infrastructure/resource-repository.js) 以根为单位保存内容和摘要树，通过同一事务提交目录与内容。内部节点无独立中央记录、编号或目录项。根级并发令牌只用于避免覆盖其他窗口或页面会话的编辑；不写入资源地址和导出。草稿按编辑地址保存。
- 导出沿三类关系从 `entry` 遍历，按完整地址去重。直接导出内部节点不会带上无关的上级或兄弟；它们只有在关系可达时才会进入导出。找不到的目标写入 `missing`。导出读取当前已发布内容。

| 操作 | 输入与可见结果 |
| --- | --- |
| `search` / `browse` | 搜索根目录；按地址查看当前条目的直属子项和上级。 |
| `open` | 按完整地址读取内容、关系目标和反向批注；查不到则返回 `missing`。 |
| `publish` / `submitPageDraft` | 素材库发布独立根。网页反馈由共享草稿发布并检查已观察的页面版本及已发布素材版本。 |
| `save` / `addComment` | 更新选定地址的内容与关系，或在选定素材下收纳一条新批注。 |
| `move` / `promote` / `remove` | 校验当前归属和并发令牌后提交；移动和提升返回新地址。 |
| `export` | 从选定素材地址生成可达集合。 |
| `format` | 通过各注册素材类型的 `format(data)` 取得可读字段，由 Markdown 组装器按页、批注与引用关系排列，使用稳定素材地址生成 API 链接。 |

素材类型可在 `format(data)` 返回简短的 `name`、`body` 或 `fields`。HTML 元素直接展示原始 CSS 定位、位置和现有文字；React 组件贡献已采集的组件名和源码位置。附件链接直接打开图片或下载文件；图片评论用缩进的 `**Feedback:**` 行。草稿句柄、版本和重试键独立于公开素材地址。

采集端把一次选择解析为注册的 `kind` 和可序列化的 `data`；素材类型注册负责 `validate`、`summary`、`anchors`、`preview` 和 `format`。一个点选目标是一个 `dom-element` 资源，DOM 与 React 信息共用地址。`component` 保存组件路径和源码摘要；`diagnostic` 保存目标及祖先的 React props、state、hooks 和快照范围。`details` 保存采集时间、`classes`、`attributes`、`inlineStyle`、`computedStyle` 及常用 DOM `properties`（表单状态、滚动位置和尺寸），不枚举任意自定义属性或执行自定义 getter。详细信息通过目标资源的 `open` 或导出读取，默认 Markdown 只呈现定位与组件摘要，不展开现场快照，也不生成 React JSON 子资源。提交时 `react` 授权只控制目标上的诊断字段；普通文件和图片均由附件关系表达，并统一受 `images` 授权控制。
# 页面布局草稿

`LayoutDraft` 是一个页面中布局区块与父子关系的所有者。区块 ID 在草稿中稳定，删除后不复用；容器不能成为自己的后代。直接子区块以容器左上角为坐标原点，顶层区块使用文档坐标。移动容器会改变后代的绝对位置，换父节点时保留区块的绝对位置。占位区块携带类型、尺寸、文字和评论；真实元素还保存 DOM 定位与组件摘要，区块几何变化作为布局反馈，不改写网页源文件。

页面布局和线框是同一草稿的不同视图。浏览器对象、草稿恢复、资源发布和提交共用同一布局快照；Markdown 以树和局部坐标展示，提交保留可供代理读取的结构化快照。
# UI implementation boundaries

The library is a full-height review inbox with a tinted index and an independently scrolling reader. At 780px and below the index and reader share one viewport. System Chinese type, blue selection and copy actions, and thin separators keep page feedback and replies ahead of source metadata. Review state belongs to the browser origin and is keyed by root ID and stamp.

The layout draft remains the owner of identity, hierarchy and persisted geometry. `ui/overlay/layout/layout-adapter.ts` projects it into document coordinates; React requests draft operations rather than storing a competing layout graph.

```text
ui/overlay/layout/
  canvas/     pointer sessions, keyboard commands, bounds and alignment
  catalog/    grouped component choices and draft actions
  preview/    noninteractive wireframe scenes shared by canvas and catalog
  layout-overlay.tsx   compose scope, tree, canvas, catalog and note editor
ui/design-system/
  icons/      Lucide glyphs and state transitions (see extension/LICENSE-lucide-react.txt)
  motion/     panel presence and host-page pause/resume
  operations/ supersedable asynchronous feedback
  styles/     ShadowRoot baseline and root-local stylesheet installation
```

The public component kinds, default dimensions, page API and stored draft representation remain unchanged. Wireframe illustrations and icon drawings are newly rendered representations; pixel-identical artwork is not a requirement. Existing component and journey Stories exercise the same operations; `Wireframe.stories.tsx` covers the full catalog and `PlaceAndRemoveBlock` covers placement through the normal overlay.
