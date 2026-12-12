# 安全与隐私边界

适用 Annotation All v0.1.0。这里说明数据路径与报告方式，不构成安全认证或审计证明。

## 本机服务与权限

- 服务默认仅绑定 `127.0.0.1:4400`，是单工作区本机服务。普通素材库无需 Agent 令牌，不开放跨源访问。回环绑定不等于可安全暴露公网；共享本机进程与用户仍属于本地信任边界。
- MCP `/mcp` 与 SSE `/api/v1/events` 需要 `ANNOTATION_AGENT_TOKEN` 对应的 Bearer 令牌。使用长随机令牌，仅在可信本机配置保存；发现泄漏后更换令牌、重启服务并更新客户端。
- 可选 Webhook 使用 `ANNOTATION_WEBHOOK_URL`；`ANNOTATION_WEBHOOK_TOKEN` 是出站认证。启用前确认目的地与数据接收权限。接收方持久处理 `Idempotency-Key`，不要因重复事件重复执行动作。
- 扩展后台验证内部消息来源，host permission 限本机回环地址。目标范围包括开放 Shadow DOM 和同源 iframe；跨源 iframe 与 canvas 不做内部选取承诺。

## 数据保存在何处

草稿、离线资源、附件字节与待同步写入在扩展 IndexedDB；本机 SQLite 保存已发布资源、附件、版本、提交和回执。服务恢复后队列同步；产品不要求 Annotation All 云账号，也不内置云同步。连接外部 Agent 或 Webhook 后，数据会遵循你配置的接收方及其数据处理规则。

React/DOM 诊断可能含 props、state、hooks、属性、表单状态和样式等现场数据，截图可能含可见个人信息。发送前检查确认面板：可取消 React JSON、按需选择图片。复制 Markdown 同样可能带有页面位置和正文，应按接收渠道审阅。

## Agent 能读取什么

MCP 读取已发送的冻结提交，不开放未发送草稿。快照沿自有关系生成，不自动遍历外部引用。未授权附件不进入快照；图片授权只包含当次成品，不包含原图。取消 React 诊断只改变提交内容，本地保存内容仍保留。

Agent 不是由扩展托管的执行器。收到事件或发送排队不会自动授权代码修改、命令执行或外部发布。用户应在所用 Agent 客户端中决定后续权限。

## 报告漏洞

优先使用仓库 **Security → Advisories → Report a vulnerability**（仅在维护者已启用私密报告时可用）：<https://github.com/aigotowork/annotation-all/security/advisories>。若未启用，请在普通 Issue 仅请求私密联系渠道，等待维护者提供方式后再提交敏感细节。当前材料未指定安全邮箱或响应 SLA。

报告包含影响版本、最小脱敏复现、受影响边界、预期/实际行为与影响分析。不要附真实令牌、数据库、私密页面截图或可公开利用的完整载荷。维护者确认后协调修复与披露时间；本文件不宣称已有多版本维护承诺。
