# Annotation All 统一目标与证据契约（Target & Evidence Contract）

> 版本：1.0  
> 目标：为 DOM、React、未来框架（Vue / Svelte / Web Components）以及 Canvas / WebGL / SVG 场景提供**同一套采集、序列化、交付与验证契约**，确保服务端、控制中心与 Agent 协议无需因渲染载体变化而分叉。

---

## 1. 设计原则

1. **渲染载体无关（Surface-Agnostic）**：服务端 `Submission`、`FeedbackTask` 与控制中心只消费标准化的 `TargetDescriptor` 与内容寻址附件，不硬编码 DOM 或 React 内部结构。
2. **定位器冗余（Multi-Strategy Locators）**：每个目标必须提供至少一种稳定定位策略（CSS 选择器、节点 ID、场景路径或归一化坐标），保证页面重构后仍可辅助定位。
3. **证据分级授权（Scoped Disclosure）**：基础定位与外观元数据默认随反馈交付；深度运行时诊断（React hooks/state、Canvas 场景树内部状态、控制台日志）受统一 `sharing` 开关控制。
4. **前后验证对称（Before / After Symmetry）**：采集侧的 `submission.attachments`（Before）与执行侧的 `agent_artifacts`（After）共享同一内容寻址存储（SHA-256）与安全 MIME 边界。

---

## 2. TargetAdapter 扩展契约（采集端）

所有未来接入的渲染体系（DOM、React、Canvas 2D/WebGL、SVG、Vue 等）均实现同一适配器接口：

```ts
export interface TargetAdapter {
  /** 唯一适配器标识，如 "dom" | "react" | "canvas-scene" */
  readonly id: string;
  /** 检测当前文档或命中元素是否支持该适配器 */
  supports(element: Element, doc: Document): boolean;
  /** 根据视口坐标或元素命中具体目标（Canvas 可返回场景节点） */
  hitTest(input: { element: Element; x: number; y: number }): unknown | null;
  /** 投影为标准 TargetDescriptor（必须纯 JSON 可序列化） */
  describe(hit: unknown, options: { includeDiagnostic: boolean }): TargetDescriptor;
}
```

### 2.1 标准 TargetDescriptor 数据契约

```ts
export interface TargetLocator {
  /** 定位策略：css | id | scene-path | bbox-ratio | component-path */
  strategy: string;
  value: string;
}

export interface TargetDescriptor {
  /** 契约版本，当前固定为 1 */
  schemaVersion: 1;
  /** 产出该目标的适配器标识 */
  adapter: "dom" | "react" | "canvas-scene" | string;
  /** 目标语义类型：dom-element | viewport-point | canvas-node */
  kind: string;
  /** 来源页面 URL */
  url: string;
  /** 至少一条定位器 */
  locators: TargetLocator[];
  /** 几何信息（视口坐标 + 可选画布局部坐标） */
  geometry: {
    viewportRect: { x: number; y: number; width: number; height: number };
    localRect?: { x: number; y: number; width: number; height: number };
  };
  /** 面向人类与 Agent 的语义摘要 */
  semantic: {
    label: string;
    tagOrType: string;
    hierarchyPath?: string[];
    sourceLocation?: string | null;
  };
  /** 可选深度运行时诊断（受 sharing.react / sharing.diagnostic 控制） */
  diagnostic?: Record<string, unknown>;
}
```

### 2.2 Canvas / WebGL 场景接入映射示例

当业务应用基于 Canvas（如设计画布、流程图、地图、游戏 UI）声明场景检查桥接（例如 `window.__ANNOTATION_CANVAS_BRIDGE__`）时，无需修改服务端或控制中心：

- `adapter`: `"canvas-scene"`
- `locators`: `[{ strategy: "scene-path", value: "stage/layer-nodes/card-42" }, { strategy: "bbox-ratio", value: "0.32,0.41,0.18,0.12" }]`
- `geometry`: `{ viewportRect: { ... }, localRect: { x: 420, y: 310, width: 240, height: 120 } }`
- `semantic`: `{ label: "CheckoutCard", tagOrType: "GroupNode", hierarchyPath: ["Stage", "FlowLayer", "CheckoutCard"], sourceLocation: "src/canvas/nodes/CheckoutCard.ts:48" }`
- Markdown 导出层与控制中心按同一字段渲染，Agent 按同一 `task_url` 与 `feedbackId` 闭环处理。

---

## 3. 验证产物契约（Verification Artifacts · After Evidence）

Agent 完成修复并真实在浏览器中核验后，可通过能力链接上传修复后的验证截图，使人类在控制中心直接对比 Before/After：

- **上传接口**：`POST /api/v1/agent/tasks/<12位令牌>/artifacts`
- **请求体**：
  ```json
  {
    "round": 1,
    "requestId": "artifact-after-1",
    "name": "inbox-after.png",
    "mimeType": "image/png",
    "base64": "<base64 bytes>",
    "caption": "修复后控制中心收件箱首屏",
    "feedbackId": "可选，关联某条具体 feedback.id"
  }
  ```
- **限制与安全**：
  - 仅允许 `image/png`、`image/jpeg`、`image/webp`；单张上限 5 MiB；单轮上限 12 张。
  - 复用服务端 `submission_blobs`（SHA-256 内容寻址去重），通过 `GET /api/v1/library/artifacts/<hash>` 只读返回并附 `X-Content-Type-Options: nosniff`。
  - 同 `requestId` 幂等重放，同键异体返回 `409 IDEMPOTENCY_KEY_REUSED`。
- **OpenCode 插件工具**：`annotation_upload_artifact({ taskUrl, round, filePath, caption?, feedbackId?, requestId? })`，直接从本地磁盘读取截图文件并上传。
