# 安全与隐私边界

适用 Annotation All v0.2.0。这里说明数据路径、信任边界与报告方式，不构成安全认证或审计证明。

## 本机服务与权限

- 服务默认仅绑定 `127.0.0.1:4400`，是单工作区本机服务；普通素材库与控制中心不开放跨源访问。如需跨设备或局域网访问，可显式设置 `HOST=0.0.0.0`（可信局域网免登录，不可直接暴露公网）。
- OpenCode V2 配对凭据（`token`）仅保存在服务端 SQLite 中，不回传给浏览器或前端页面，也不固化到单条任务记录。
- Agent 任务能力链接（`/api/v1/agent/tasks/<12位令牌>`）按轮次签发：新一轮开始或重派后旧令牌立即失效。所有状态汇报与验证截图上传均按 `round` 与 `requestId` 幂等校验。
- 扩展后台验证内部消息来源，目标采集范围支持开放 Shadow DOM 与同源 iframe；跨源 iframe 与未接入桥接的 Canvas 使用外层元素作为目标。

## 数据保存在何处

草稿、离线资源、附件字节与待同步写入保存在扩展 IndexedDB；本机 SQLite 保存已发布资源、附件 BLOB、不可变提交快照、任务状态机、Agent 回复与验证截图。产品不要求云账号，也不内置云同步。连接 OpenCode 或将任务包复制给外部 Agent 后，数据遵循你配置的 Agent 客户端处理规则。

React/DOM 诊断可能含 props、state、hooks、属性、表单状态与样式等现场数据，截图可能含可见个人信息。发送前可按需关闭 React 诊断或图片附件；复制 Markdown 或外部 Agent 任务包同样包含页面位置与正文，应按接收渠道审阅。

## Agent 能读取与回写什么

- Agent 仅能读取已冻结的提交快照与当次明确授权的附件（不含未发送草稿、不含图片原图、不自动遍历外部引用）。
- Agent 上传的验证截图限制为 `image/png`、`image/jpeg`、`image/webp`，单张上限 5 MiB、单轮上限 12 张，服务以 `X-Content-Type-Options: nosniff` 与严格 CSP 提供只读展示。
- Agent 只能将任务推进到 `running` / `blocked` / `failed` / `review`；只有人类在控制中心验收后才能标记 `resolved`。
- Agent 不是由扩展托管的执行器，代码修改、命令执行与发布权限由你所使用的 Agent 客户端控制。

## 报告漏洞

优先使用仓库 **Security → Advisories → Report a vulnerability**（仅在维护者已启用私密报告时可用）：<https://github.com/aigotowork/annotation-all/security/advisories>。若未启用，请在普通 Issue 仅请求私密联系渠道，等待维护者提供方式后再提交敏感细节。

报告请包含影响版本、最小脱敏复现、受影响边界、预期/实际行为与影响分析；不要附真实配对令牌、数据库或私密页面截图。
