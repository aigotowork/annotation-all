# Annotation All — 30 秒品牌宣传片分镜与声音脚本

- **片名**：Annotation All — *Web feedback, handed to your agent.*
- **规格**：`1920 × 1080`（16:9），`30 fps`，总时长 `30.0 秒`（`900 帧`）
- **Remotion Composition**：`AnnotationAllPromo1080p`（`video/AnnotationAllPromo.tsx`）
- **美学体系**：*Precision Spatial Studio（精密空间工作室）* — Obsidian 深黑曜石画布（`#0f1013` / `#16171a` / `#1e1f22`）+ 受保护电光钴蓝焦点色（`#3c82f7` / `#2563eb`）+ Emerald 状态绿（`#4ade80`）+ Code Violet 技术标识紫（`#c792ea`）+ Crisp Ink（`#f5f6f8`）
- **节奏网格**：`120 BPM`（1 拍 = `0.5s` = `15 帧`；1 小节 = `2.0s` = `60 帧`；全片 `15` 小节）
- **缓动基准**：`cubic-bezier(0.16, 1, 0.3, 1)`（品牌原生 `--aa-ease-out`）与高阻尼 `spring({ damping: 24, stiffness: 180 })`（无廉价弹跳）

---

## 全局视觉与听觉连续性

| 维度 | 设计规范 |
|---|---|
| **持久化背景世界** | `#0f1013` 深黑曜石画布 + `48px` 极细坐标微网格（`rgba(255,255,255,0.035)`）+ 随五幕情绪微移的柔和钴蓝环境景深光晕（不喧宾夺主）。 |
| **全局微框架（Chrome）** | 左上角 `ANNOTATION ALL` 极细标识；右上角实时幕次与等宽时间码 `01 / 05 · 00:04.5`；底部 `3px` 钴蓝进度轨（Scene 5 落版淡出以保持最终徽章纯净）。 |
| **字体排印** | `Inter` + `PingFang SC` 无衬线主标题；`JetBrains Mono` / `SF Mono` 等宽字体用于 `#100.1`、`[100.1.1]`、MCP 工具名与坐标数据（开启 `tabular-nums`）。 |
| **声音设计** | 30.0 秒现代极简电子氛围垫乐（A 小调/C 大调五声温和合成器 Pad + 120 BPM 克制低频脉冲），搭配关键帧精准同步的清脆机械 UI 音效（取景锁定、聚合冲击、鼠标落点、HUD 展开、MCP 数据脉冲、Emerald 完成和弦）。 |

---

## 五幕分镜脚本（帧级精确）

### Scene 1：品牌揭幕（Brand Reveal）
- **时间 / 帧段**：`0.0s – 4.5s`（`Frame 0 – 135`，共 `135 帧`）
- **核心信息**：确立 Precision Spatial Studio 工程美学与品牌主标语。
- **画面与动效**：
  - `f0 – f32`：48px 坐标微网格渐显，光学取景器瞄准框从 `1.65×` 外扩态以 `--aa-ease-out` 曲线精密收缩，四角准星刻度亮起并锁定在画面中心。
  - `f22 – f62`：取景框描边顺滑过渡为锁定矢量 Logo（`logo-mark-dark` 几何路径），右上角电光钴蓝坐标锚点 `(102, 26)` 轻微定格，`A` 字建筑切片淡入就位。
  - `f52 – f112`：Logo 平稳上移让出视觉中心；Eyebrow `LOCAL-FIRST WEB FEEDBACK · MCP-READY`、主标语 **「把网页反馈，交给你的 Agent。」** 与英文副标 **“Web feedback, handed to your agent.”** 在固定槽位内逐层浮现（无居中跳动）。
  - `f112 – f135`：画面稳定停留供阅读，最后 12 帧柔和淡出切换至 Scene 2。
- **字幕 / 文案**：
  - Eyebrow：`LOCAL-FIRST WEB FEEDBACK · MCP-READY`
  - CN：`把网页反馈，交给你的 Agent。`
  - EN：`Web feedback, handed to your agent.`
- **音效节点**：
  - `0.0s (f0)`：氛围垫乐柔和淡入（Fade-in `0.8s`）。
  - `0.9s (f27)`：精密取景器锁定清脆音（`Reticle Lock`）。

---

### Scene 2：痛点破局（From Noise to Coordinate）
- **时间 / 帧段**：`4.5s – 9.5s`（`Frame 135 – 285`，共 `150 帧`）
- **核心信息**：终结碎片化截图与聊天来回，把模糊反馈坍缩为一个可寻址的空间坐标。
- **画面与动效**：
  - `f135 – f205`（幕内 `0 – 70f`）：5 张略带倾斜角度的凌乱聊天/截图气泡卡片从四周错落浮现，呈现真实团队沟通痛点：
    1. `screenshot_final_v3.png`
    2. `「你说的是哪个按钮？」 / Which button do you mean?`
    3. `「复现步骤呢？」 / Steps to repro?`
    4. `「是哪个 React 组件？」 / Which component is this?`
    5. `「改 padding 还是 margin？」 / Padding or margin?`
  - `f205 – f245`（幕内 `70 – 110f`）：中心亮起钴蓝校准脉冲环，5 张混乱气泡沿径向加速向屏幕中心坍缩、透明度归零，化为一枚极简锐利的电光钴蓝空间锚点 **`#100.1`**，外围展开 `1.5px solid #3c82f7` 精密选框与四角 `6px` 实心微锚点。
  - `f245 – f285`（幕内 `110 – 150f`）：下方稳步呈现收束文案，为下一幕真实页面演示建立空间坐标心智。
- **字幕 / 文案**：
  - CN：`告别模糊截图。把问题钉在精准坐标上。`
  - EN：`Leave vague screenshots behind. Pin one exact coordinate.`
- **音效节点**：
  - `4.8s (f144)`：轻微气泡浮现微音。
  - `6.9s (f207)`：低频聚合扫频 + 干脆的坐标落锁音（`Collapse & Pin Lock`）。

---

### Scene 3：核心演示（Spatial Annotation · React Diagnostics · Wireframe）
- **时间 / 帧段**：`9.5s – 17.0s`（`Frame 285 – 510`，共 `225 帧`）
- **核心信息**：在真实网页上直接落点 `#100.1`，自动采集 React 组件树与线框布局草稿。
- **画面与动效**：
  - `f285 – f318`（幕内 `0 – 33f`）：暗色浏览器窗口 `app.local/orders`（`OrdersPage`）以精密阻尼浮现，展示侧栏、统计 KPI 与订单表（含 `Delayed` 状态胶囊与 `Retry Sync` 操作区）。
  - `f318 – f360`（幕内 `33 – 75f`）：矢量指针沿平滑曲线移动至 `OrderStatus` 状态胶囊，点击触发钴蓝涟漪，落点 **`#100.1`** 与细线取景选框（`1.5px #3c82f7` + 四角锚点）瞬间锁定目标元素。
  - `f360 – f420`（幕内 `75 – 135f`）：右侧毛玻璃 HUD 面板（`rgba(30,31,34,0.84)` + `1px` 细边框）滑入展开：
    - 显示锚点 **`#100.1`** 与批注正文：`对齐状态胶囊并补充失败原因提示`；
    - 逐级点亮 **React Component Tree**：`OrdersPage → OrderTable → OrderRow → OrderStatus`；
    - 展示 Code Violet 技术元数据：`src/orders/OrderStatus.tsx:42`、`props: { status: "delayed" }`。
  - `f420 – f510`（幕内 `135 – 225f`）：HUD 顶部标签平滑切换高亮 `Wireframe`，浏览器画布无缝叠加**线框布局模式（Wireframe Overlay）**：虚线容器框、布局层级标识（`OrderRow · Flex`、`gap: 12px`、`align: center`），直观演示无需修改源码即可提交布局反馈。
- **字幕 / 文案**：
  - CN：`点选元素落点 #100.1 · 同步采集 React 组件树与线框布局`
  - EN：`Pin #100.1 on the element · Capture React component tree & wireframe layout`
- **音效节点**：
  - `11.7s (f351)`：清脆的鼠标点击与锚点落位音（`UI Click + Pin`）。
  - `12.2s (f366)`：毛玻璃 HUD 展开气感微音（`HUD Whoosh`）。
  - `14.1s (f423)`：线框模式切换微清脆音（`Wireframe Toggle`）。

---

### Scene 4：资源图与 MCP 闭环（Resource Graph → Local SQLite → AI Agent）
- **时间 / 帧段**：`17.0s – 24.0s`（`Frame 510 – 720`，共 `210 帧`）
- **核心信息**：反馈拥有可寻址资源、在本机保存，并可由用户配置的 MCP 客户端读取。Agent 是否运行、修改代码或回复，取决于用户单独配置的工作流；影片用明确标注的概念性终端示意后续可能发生的步骤。
- **画面与动效**：
  - `f510 – f555`（幕内 `0 – 45f`）：三段式工程架构管线横向展开：
    - **左列（Addressable Resource Graph）**：可寻址节点树逐级亮起：`[100] Orders Feedback` → `[100.1] OrderStatus Target` → `[100.1.1] React Diagnostics & Wireframe`、`[100.1.2] Annotated Screenshot`。
    - **中枢（Local-First Sync）**：`IndexedDB` → `127.0.0.1:4400 · SQLite`，带 `Local-First · Idempotent` 状态胶囊。
    - **右列（AI Coding Agent Terminal）**：Streamable HTTP `/mcp` 连接终端。
  - `f555 – f635`（幕内 `45 – 125f`）：两段连接管线发射电光钴蓝流光脉冲，数据从 `[100.1.1]` 经本地 SQLite 到达 MCP 接口。终端明确标记为用户配置的外部 Agent 概念演示，不代表 Annotation All 启动 Agent 或实际执行代码变更：
    - `→ MCP get_submission("100.1")  200 OK`
    - `  read [100.1.1] OrderStatus.tsx:42 + layout draft`
    - `  Illustrative · user-configured agent workflow`
    - `→ MCP reply_to_feedback("100.1")  200 OK`
  - `f635 – f720`（幕内 `125 – 210f`）：Annotation All 一侧以 **`Submission Queued` / `提交已排队`** 收尾。画面保持等待 Agent 的状态；不展示已修复、测试通过或已回复。MCP Agent 后续读取与回复能力由产品支持，但真实处理结果不由本片或 Annotation All 自动保证。
- **字幕 / 文案**：
  - CN：`[100.1.1] 可寻址资源图 · 本地 SQLite · 将固定提交交给已配置的 MCP Agent`
  - EN：`Addressable [100.1.1] graph · Local SQLite · frozen handoff to a configured MCP agent`
- **音效节点**：
  - `18.6s (f558)`：数据脉冲流动音（`Data Pulse 1`）。
  - `20.2s (f606)`：MCP 请求送达微音（`Data Pulse 2`）。
  - `21.4s (f642)`：提交排队提示音，表达 Annotation All 已接受本机队列写入，不表达代码修复成功。

---

### Scene 5：特性快闪与品牌落版（Capabilities + End Card）
- **时间 / 帧段**：`24.0s – 30.0s`（`Frame 720 – 900`，共 `180 帧`）
- **核心信息**：浓缩四大工程底座事实，最终定格在锁定版 Annotation All 徽章、主标语与 GitHub 仓库地址。
- **画面与动效**：
  - `f720 – f795`（幕内 `0 – 75f`）：四张精密黑曜石特性卡片按 120 BPM 拍点依次落位（每 10 帧一张），快速建立工程信任：
    1. `Local-First` — `IndexedDB + 127.0.0.1 SQLite`
    2. `Chrome MV3` — `Standalone Extension · Zero Cloud Lock-in`
    3. `Open Shadow DOM` — `Same-Origin Iframe & Wireframe Drafts`
    4. `MCP Native` — `Streamable HTTP · SSE · Webhook`
  - `f795 – f832`（幕内 `75 – 112f`）：特性卡片柔和退隐，完整锁定版 **`logo-badge.svg`** 圆角黑曜石徽章 + **`Annotation All`** 字标组合在中心以精密缩放（≤ 4% 过冲）落位，主标语与仓库地址胶囊依次显现。
  - `f832 – f900`（幕内 `112 – 180f`，`2.27s` 静态定格）：完整落版保持静止稳定（满足 `≥ 1.5s` 品牌落版驻留规范），画面纯净克制。
- **字幕 / 文案**：
  - 主标语：`把网页反馈，交给你的 Agent。`
  - 英文标语：`Web feedback, handed to your agent.`
  - 官网入口：`annotation-all.aigotowork.work`
- **音效节点**：
  - `24.1s – 25.1s`：四声轻盈节拍微点（对应 4 张特性卡片落位）。
  - `26.7s (f801)`：温暖收尾主和弦（`End Card Resolve`）。
  - `28.8s – 30.0s`：音乐柔和淡出至静音。

---

## 关键帧验收清单（Contact Sheet 6 帧采样）

**当前状态：** 2026-12-12 按下列帧号重新渲染六张静帧并目视检查；Scene 4 已改为“Submission Queued”，不显示产品自动修复。新版 1920×1080、30fps、900 帧 MP4 已完整解码，时长 30 秒。新联系表为 `assets/video/keyframes-contact-sheet.png`。

| 序号 | 采样时间 | 对应帧 | 覆盖幕次 | 验收重点 |
|---|---|---|---|---|
| 1 | `00:03.0` | `f90` | Scene 1 品牌揭幕 | Logo 完整锐利、中英主标语无裁切、网格清晰 |
| 2 | `00:06.2` | `f186` | Scene 2 痛点展示 | 凌乱痛点气泡层次清晰、可读性佳 |
| 3 | `00:08.5` | `f255` | Scene 2 痛点破局 | `#100.1` 空间锚点与精密选框锐利聚焦 |
| 4 | `00:15.2` | `f456` | Scene 3 核心演示 | `OrdersPage` 暗色浏览器 + `#100.1` + 毛玻璃 HUD + React 组件树 + 线框叠加 |
| 5 | `00:22.2` | `f666` | Scene 4 MCP 交付 | `[100.1.1]` 资源树 → 本地 SQLite → 固定提交已排队；用户配置的 Agent 后续步骤有明确标注 |
| 6 | `00:28.5` | `f855` | Scene 5 品牌落版 | 完整 `logo-badge` + `Annotation All` + 主标语 + `annotation-all.aigotowork.work` |

**验收结果：** 六帧目视检查通过，主体文案及落版无明显裁切，f666 的 `Submission Queued`、等待 Agent 状态及概念流程说明可见。封面为 f855，1920×1080；联系表为 2 列 × 3 行，3000×2739。静帧采样与全片解码不等于连续播放的完整视听审查，也不构成真实 MCP Agent 端到端验证。
