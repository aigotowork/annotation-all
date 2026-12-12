# Annotation All — Brand Visual Guidelines

> **Version**: `v0.1.0` · **Aesthetic**: *Precision Spatial Studio（精密空间工作室）*<br>
> **Repository**: `https://github.com/aigotowork/annotation-all`<br>
> **Token Source of Truth**: [design-tokens.css](./design-tokens.css) · [design-tokens.json](./design-tokens.json)（与产品原生 `ui/design-system/tokens.scss` 语义严格对齐）

---

## 1. 品牌视觉概念（Creative Direction）

### 核心定位与美学语言
**Annotation All** 是连接「人类视觉批注」与「本地素材库 / AI Agent (MCP) 结构化上下文」的精密空间工具。<br>
品牌视觉确立为 **Precision Spatial Studio（精密空间工作室）**：克制、精准、低噪点，以一线开发者工具（Linear / Raycast / Zed）的工程工艺标准为基准，拒绝廉价霓虹发光、彩虹渐变和无意义的装饰元素。

### 情感目标（Emotional Target）
1. **外科级精准（Surgical Clarity）**：每个选框、锚点与编号坐标都像光学取景器或建筑制图仪一样经过校准。
2. **克制的专业感（Quiet Authority）**：深黑曜石（Obsidian）画布作为绝对主角，电光钴蓝（Electric Cobalt）作为受保护的唯一核心焦点色。
3. **空间直觉（Spatial Fluency）**：把「指着屏幕说这里要改」的人类直觉，无缝转译为 `#100.1` 坐标编号、DOM 选择器与结构化上下文。

### 视觉灵感来源（Muses → Abstractions）
| Muse | 提炼的抽象视觉元素 | 在品牌与产品中的应用 |
|---|---|---|
| **光学取景器（Optical Viewfinder）** | 开放式精密圆角取景框、1px 细线标尺 | Logo 外框、网页元素选中态选框、Hero 背景微网格 |
| **建筑蓝图与坐标印章（Coordinate Stamp）** | 等宽数字坐标标签 `#100.1`、严格 8px 空间节律 | 批注编号徽章、信息密度分层、营销图注标尺 |
| **现代精密开发工作室（Precision Dev Studio）** | 黑曜石层级表面、1px 极细半透明边框、毛玻璃浮层 | 暗色主界面、HUD 悬浮工具条、品牌视觉卡片 |

---

## 2. Logo 视觉系统（Logo System）

### 2.1 核心几何隐喻
Logo 由三个高度凝练的几何部件构成，共同表达「**空间定位 + 批注锚点 + Annotation 的 A**」：
1. **开放式精密取景框（Open-Corner Viewfinder Frame）**：包裹左上、左下、右下三个圆角，刻意在右上角留出精准开口，形成空间捕获与视口标定的视觉张力。
2. **电光钴蓝坐标锚点（Spatial Coordinate Node）**：悬浮于右上角开口几何中心 `(102, 26)`，象征落在目标元素上的批注锚点（`#100.1`），与外框两端保持严格对称的 `12.1px` 呼吸间距。
3. **建筑感几何「A」（Architectural Geometric "A"）**：居中并向左微调 `-2px` 进行光学平衡（`cx = 62`），以利落的平顶几何切片与清晰内三角负空间，确保在 **16×16px** 极小尺寸下依然锐利可辨。

### 2.2 构造网格与安全间距（Grid & Clear Space）
- **基准画板**：`128 × 128` 像素网格（完美整除 `16 / 32 / 48 / 64 / 128 / 512`）。
- **核心线宽**：外框描边 `10px`（在 `16px` 图标下映射为 `1.25px`，清晰不糊边）；几何 `A` 笔画水平宽度 `10.5px`，与外框视觉重量一致。
- **最小安全间距（Clear Space）**：四周保留不小于 **1× 锚点直径（`24px` 基准 / 图标高度的 `18.75%`）** 的净空区域，禁止任何文字、边框或元素侵入。
- **最小使用尺寸（Minimum Size）**：
  - 独立图形 Mark / App Badge：数字端最小 **`16 × 16 px`**（Chrome 扩展工具栏 / Favicon）。
  - 横向组合 Wordmark：数字端最小宽度 **`120 px`**（高度 `28 px`）。

### 2.3 标准资产清单（Locked Assets）
所有 Logo 均作为**锁定资产（Locked Element）**交付，下游页面与文档应直接引用，严禁重新拼装或单独改色：

| 文件路径 | 用途 | 适用背景 |
|---|---|---|
| `brand/logo/logo-mark.svg` | 主彩色品牌图标（电光钴蓝微渐变） | 浅色/中性背景、品牌展示 |
| `brand/logo/logo-mark-dark.svg` | 深色背景高对比图标（Crisp Ink + Cobalt 锚点） | Obsidian 深色界面、暗色 Hero |
| `brand/logo/logo-mark-light.svg` | 浅色背景高对比图标（Ink Black + Cobalt 锚点） | 白色文档、浅色界面 |
| `brand/logo/logo-mark-mono.svg` | 纯单色 `currentColor` 图标 | 水印、单色印刷、CLI/终端、导航小图标 |
| `brand/logo/logo-wordmark-dark.svg` | 深色横向组合（Mark + `Annotation All`） | 暗色导航栏、GitHub Dark README、OG 图 |
| `brand/logo/logo-wordmark-light.svg` | 浅色横向组合（Mark + `Annotation All`） | 浅色导航栏、白底文档、GitHub Light README |
| `brand/logo/logo-badge.svg` | 圆角黑曜石底座徽章 | Chrome 扩展图标、GitHub Org/Repo 头像、社交头像 |
| `brand/logo/png/icon-{16,32,48,128,512}.png` | 像素对齐高清 PNG 图标包 | 直接填入 `extension/manifest.json` 的 `icons` 字段及应用商店 |

### 2.4 SAD 质量自检（Simple · Appropriate · Distinct）
- **Simple（简洁性）**：完全移除色彩后（见 `logo-mark-mono.svg`），仅靠外框缺口、坐标圆点与几何 A 的轮廓即可在 `16px` 到 `512px` 之间保持 100% 同一套结构、无须为小尺寸另画简化版。
- **Appropriate（契合度）**：圆角取景框 + 空间锚点精准呼应「网页与截图批注」，几何克制感直击工程师、设计师与 AI 工作流用户审美。
- **Distinct（辨识度）**：区别于常见「画笔/铅笔/对话框气泡」批注类图标，以精密取景框缺口 + 悬浮锚点形成高辨识度剪影。*(注：对外正式商标注册前仍需独立商标检索确认。)*

---

## 3. 色彩体系（Color System）

### 3.1 核心原则
- **暗色优先（Obsidian-First），双主题语义对齐**：暗色模式以 `#1e1f22` / `#16171a` 为核心工作台，营销展示画布延伸至 `#0f1013` 以增强景深；亮色模式以 `#ffffff` / `#f5f6f8` 保持同等清晰的层级。
- **受保护的行动色（Protected Action Color）**：电光钴蓝（`#3c82f7` / `#2563eb`）是品牌唯一的强视觉锚点，严格用于主 CTA、选中态选框、坐标锚点与激活状态，**禁止大面积铺底稀释焦点**。

### 3.2 深色主题色板（Dark Mode — Primary）
| 角色 | Token | HEX / RGBA | RGB | 对比度参考 | 核心用途 |
|---|---|---|---|---|---|
| Marketing Canvas | `--aa-surface-canvas` | `#0f1013` | `15, 16, 19` | — | 官网 Hero、营销长图底色 |
| Subtle Surface | `--aa-surface-subtle` | `#16171a` | `22, 23, 26` | — | 侧边栏、代码块、凹陷容器 |
| Base Surface | `--aa-surface-base` | `#1e1f22` | `30, 31, 34` | — | 主工作区、卡片默认底色 |
| Elevated Surface | `--aa-surface-elevated` | `#282a2e` | `40, 42, 46` | — | 浮层工具条、下拉菜单、Hover 卡片 |
| Primary Ink | `--aa-ink-primary` | `#f5f6f8` | `245, 246, 248` | **14.8:1** (on Base) | 主标题、正文、核心数值 |
| Muted Ink | `--aa-ink-muted` | `rgba(245,246,248,0.68)` | — | **7.2:1** (on Base) | 次要说明、时间戳、辅助标签 |
| Subtle Ink | `--aa-ink-subtle` | `rgba(245,246,248,0.48)` | — | **4.5:1** (on Canvas) | 占位符、分隔说明、页脚文字 |
| Hairline Border | `--aa-border-default` | `rgba(255,255,255,0.12)` | — | — | 1px 结构边框、面板分割线 |
| Electric Cobalt | `--aa-accent-500` | `#3c82f7` | `60, 130, 247` | **4.6:1** (on Base) | 品牌主色、选中选框、聚焦边框 |
| Action Cobalt | `--aa-accent-600` | `#2563eb` | `37, 99, 235` | **5.17:1** (`#fff` text) | 主 CTA 按钮、批注编号徽章 `#100.1` |
| Cobalt Foreground | `--aa-accent-400` | `#60a5fa` | `96, 165, 250` | **7.1:1** (on Base) | 暗色背景文字链接、高亮坐标文字 |
| Emerald Success | `--aa-success` | `#4ade80` | `74, 222, 128` | **9.8:1** (on Base) | 本地同步完成、MCP 已连接、已解决 |
| Amber Warning | `--aa-warning` | `#f59e0b` | `245, 158, 11` | **7.9:1** (on Base) | 离线待同步、队列提醒 |
| Coral Danger | `--aa-danger` | `#ff6b6b` | `255, 107, 107` | **5.8:1** (on Base) | 删除确认、选择器失效警告 |
| Code Violet | `--aa-code-violet` | `#c792ea` | `199, 146, 234` | **6.9:1** (on Base) | MCP JSON 字段、DOM 属性、技术标签 |

### 3.3 浅色主题映射（Light Mode）
- Surface：`#f8f9fb`（Canvas）/ `#f5f6f8`（Subtle）/ `#ffffff`（Base & Elevated）
- Ink：`#17181c`（Primary，17.6:1 on `#fff`）/ `rgba(23,24,28,0.66)`（Muted）
- Accent：`#2563eb`（Primary）/ `#1d4ed8`（Action，6.7:1 with `#fff` text）
- Semantic：Success `#15803d` · Warning `#d97706` · Danger `#dc2626` · Code Violet `#7c3aed`

---

## 4. 字体体系（Typography System）

### 4.1 字体栈（商用免费 / 系统原生零闪烁）
- **英文与 UI 无衬线（Display & Sans）**：`Inter`（OFL 开源商用免费）回退 `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`。
- **中文无衬线（ZH Sans）**：`"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif`。
- **代码与坐标等宽体（Mono）**：`JetBrains Mono`（OFL 开源商用免费）回退 `"SF Mono", ui-monospace, Menlo, Consolas, monospace`。所有批注编号（`#100.1`）、快捷键（`⌘⇧Y`）、DOM 选择器与 MCP JSON 必须开启 `font-variant-numeric: tabular-nums`。

### 4.2 字阶与排印规范
| 层级 | Token | 字号 | 行高 | 字重 | 字距 | 适用场景 |
|---|---|---|---|---|---|---|
| Hero Display | `--aa-text-5xl` | `64px` | `1.08` | `600` | `-0.035em` | 落地页主标题（Desktop） |
| Section Display | `--aa-text-3xl` | `36px` | `1.18` | `600` | `-0.025em` | 核心特性大标题 |
| Heading | `--aa-text-2xl` | `28px` | `1.25` | `600` | `-0.02em` | 模块标题、文档 H2 |
| Card Title | `--aa-text-xl` | `22px` | `1.35` | `600` | `-0.015em` | 卡片主标题 |
| Body | `--aa-text-base` | `16px` | `1.55` | `400` | `-0.005em` | 常规正文、产品文档 |
| UI / Meta | `--aa-text-sm` | `14px` | `1.50` | `500` | `0` | 工具栏、按钮、属性列表 |
| Coordinate / Micro | `--aa-text-xs` | `12px` | `1.40` | `600` (Mono) | `+0.01em` | `#100.1` 编号徽章、快捷键、状态胶囊 |

---

## 5. 空间批注视觉语法（Spatial Annotation Grammar）

这是 Annotation All 最具辨识度的品牌视觉资产——**即使遮住 Logo，仅凭这套空间语法也能一眼认出是 Annotation All**：

1. **编号坐标徽章（Coordinate Pin Badge `#100.1`）**：
   - 背景 `--aa-pin-bg`（`#2563eb`），文字 `#ffffff`，`JetBrains Mono` 12px `600` `tabular-nums`。
   - 胶囊圆角 `9999px` 或微圆角 `6px`，外圈配 `2px` 半透明光环 `rgba(60, 130, 247, 0.35)`，在复杂网页截图上保持极高辨识度。
2. **细线空间选框（Hairline Reticle Box）**：
   - `1.5px solid #3c82f7` 边框 + 内部 `rgba(60, 130, 247, 0.10)` 轻盈填充；四角可配 `6px × 6px` 实心微锚点，呈现精密仪器瞄准感。
3. **毛玻璃悬浮批注卡（Frosted Glass HUD Card）**：
   - `background: var(--aa-surface-glass)` + `backdrop-filter: blur(14px)` + `1px solid var(--aa-border-default)` + `--aa-shadow-panel`。
   - 严格遵守**嵌套圆角公式**：`innerRadius = max(0, outerRadius - padding)`（例如外框 `14px`、内边距 `6px` 时，内部按钮圆角为 `8px` 或 `6px`）。

---

## 6. 动效曲线与节奏（Motion System）

Annotation All 的动效遵循**「精密机械阻尼，零拖泥带水」**原则：
- **主缓动曲线**：`cubic-bezier(0.16, 1, 0.3, 1)`（`--aa-ease-out`，与产品原生 `--ba-ease-out` 完全一致）——快速响应、柔和落位，绝不使用弹跳（bounce/elastic）曲线。
- **时值层级**：
  - 微交互（Hover、按钮反馈、选框高亮）：`100ms–150ms`（`--aa-duration-fast`）。
  - 浮层展开（批注卡片、工具栏、侧栏）：`200ms`（`--aa-duration-panel`）。
  - 模态与视图切换：`280ms`（`--aa-duration-modal`）。
- **无障碍兜底**：在 `@media (prefers-reduced-motion: reduce)` 下将位移动效降级为纯透明度过渡或即时切换。

---

## 7. 正误使用规范（Do / Don't）

| 维度 | Do（推荐做法） | Don't（严禁行为） |
|---|---|---|
| **Logo 锁定** | 直接放置 `brand/logo/` 中的锁定 SVG/PNG 资产，保持等比缩放与 `≥ 24px` 基准净空 | 禁止自行用系统字体重打 `Annotation All` 与图标拼装；禁止拉伸、旋转或裁切画板 |
| **Logo 配色** | 深底用 `logo-mark-dark` / `logo-wordmark-dark`，浅底用 `light` 版，单色场景用 `mono` 版 | 禁止把主色 Logo 强行染成紫色/渐变霓虹色，或给 Logo 叠加厚重外发光/立体投影 |
| **色彩克制** | 90% 画面留给黑曜石中性色与 Crisp Ink，仅在主 CTA、选框和 `#100.1` 锚点使用电光钴蓝 | 禁止在暗色卡片上使用紫蓝彩虹渐变背景、大面积霓虹光斑或超过 2 种高饱和强调色 |
| **批注语法** | 所有编号坐标与选择器使用 `JetBrains Mono` 等宽字体并保持 `tabular-nums` 对齐 | 禁止用无衬线斜体或手写体渲染 `#100.1` 坐标标签 |
| **圆角嵌套** | 遵循 `inner = max(0, outer - padding)`，保持精致紧凑的工业圆角（`6px / 10px / 14px`） | 禁止全场无脑统一套用超大圆角或内外圆角同心失调 |
