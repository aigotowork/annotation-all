# 贡献指南

欢迎为 Annotation All 提交可复现问题、文档修正、设计评审和代码改进。本文针对 v0.1.0 源码工作流，请在仓库根目录执行测试命令。

## 环境与开发

需要 Node.js 24+、npm 和 Chromium。先阅读仓库 `AGENTS.md`、`design.md`、`server/design.md` 与 `docs/feedback-delivery.md`。

```sh
npm ci
npm run build
npm run dev
```

按 [快速开始](docs/QUICKSTART.md) 加载 `extension/`，使用普通网页或 React 示例验证。更新扩展须按宿主流程重新加载或替换文件夹快照。

## 自动化验证

```sh
npm test
npm exec -- playwright install chromium
npm run test:browser
```

单元与契约测试覆盖资源模型、同步、附件校验和服务；浏览器测试使用临时 Chromium 配置与 SQLite，覆盖回复丢失重放、离线保存同步、网页修改拉回及并发冲突。不要用个人真实素材库作为测试 fixture。

## Storybook 组件工作台

```sh
npm run storybook
# 另一个终端
npm run storybook:test
npm run storybook:verify
npm run storybook:build
```

工作台默认 <http://localhost:6012/>，提供设计系统、组件状态与 J1–J5 用户旅程。`storybook:verify` 需要开发服务器已启动；`storybook:test` 含交互与严格无障碍检查。状态来自内存 fixture，不接真实服务、剪贴板或扩展权限；仅明确选择「运行场景脚本」并重新挂载后执行交互。

Storyfeedback 是开发期评审依赖，采用 PolyForm Noncommercial 1.0.0；它不属于 Annotation All 运行时功能。使用其评审集合时，提交 `.storybook/collections/` 中相关 JSON 与 assets。静态 Storybook 不提供写入服务。不要从依赖许可推断整个项目的许可，采用前核对仓库实际许可文件。

## Issue 与 PR

报告包含：版本、操作系统、宿主/Chrome 版本、复现步骤、预期和实际结果、是否离线、脱敏日志。React 来源问题注明开发/生产构建。安全漏洞走 [安全报告渠道](SECURITY.md)，避免在公开 Issue 放令牌或原始诊断。

提交 PR 时：

1. 说明用户问题与修改边界，关联相关 Issue；大范围模型变化先讨论契约。
2. 复用现有资源地址、对象 SDK 与仓储事务，不在传输层复制领域规则。
3. 保持格式与命名；不混入无关重排。保留旧数据、重试和并发写入行为。
4. 记录运行过的命令与结果；未运行项明确原因。视觉变化附真实截图与相关 Story 状态，说明键盘和无障碍验证。
5. 涉及同步、幂等键、地址迁移或授权边界时，提供专门回归用例。同步更新受影响的文档和示例。

讨论与贡献入口：<https://github.com/aigotowork/annotation-all/issues> · <https://github.com/aigotowork/annotation-all/pulls>
