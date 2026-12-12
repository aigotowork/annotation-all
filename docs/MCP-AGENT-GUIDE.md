# AI Coding Agent 接入指南

Annotation All v0.1.0 · 适用于支持 Streamable HTTP 与自定义请求头的 Claude Code、Cursor、OpenCode 和自定义 MCP 客户端。客户端须由用户安装、运行和授权；本产品不托管或自动启动 Agent。

## 1. 启动与认证

```sh
export ANNOTATION_DB="$HOME/.local/state/annotation-all/annotation-all-library.sqlite"
export ANNOTATION_AGENT_TOKEN='replace-with-your-long-random-token'
npm run server
```

连接地址 `http://127.0.0.1:4400/mcp`，transport 为 **Streamable HTTP**，每个请求携带 `Authorization: Bearer <token>`。`/mcp` 是无状态 JSON 响应接口。不要把 `/api/v1/events` 当作旧版 MCP SSE transport。

通用客户端配置示意；具体配置文件与字段由客户端版本决定，请对照客户端文档映射 `url` 与 `headers`：

```json
{
  "mcpServers": {
    "annotation-all": {
      "url": "http://127.0.0.1:4400/mcp",
      "headers": {
        "Authorization": "Bearer REPLACE_WITH_LOCAL_TOKEN"
      }
    }
  }
}
```

OpenCode 配置格式示意（确认所用版本支持 remote MCP 自定义头）：

```json
{
  "mcp": {
    "annotation-all": {
      "type": "remote",
      "url": "http://127.0.0.1:4400/mcp",
      "enabled": true,
      "headers": { "Authorization": "Bearer REPLACE_WITH_LOCAL_TOKEN" }
    }
  }
}
```

Claude Code / Cursor 可在各自 MCP 设置中添加同一 URL 和认证头；以客户端的连接验证结果和 `tools/list` 返回为准。示例中的令牌必须在本机替换，不提交到 Git。

## 2. 工具契约

| 工具 | 参数 | 作用与使用约束 |
| --- | --- | --- |
| `list_submissions` | `{after}` | 按事件序号翻页；从返回数据推进游标，不用资源 ID 替代事件序号 |
| `get_submission` | `{id}` | 读取冻结提交、证据清单与回复；使用列表返回的真实提交 ID |
| `read_attachment` | `{id, hash}` | 读取该提交获授权的内容与 Base64；hash 取自证据清单 |
| `reply_to_feedback` | `{id, stamp, feedbackId, body, requestId}` | 指向同一提交版本和反馈；在同一提交中按 requestId 去重 |

工具的精确 JSON Schema 通过 MCP `tools/list` 发现。不要假设参数类型、响应包装或额外状态字段；`stamp` 是不透明版本令牌。反馈 ID 与附件 hash 来自 `get_submission`，不从可见编号推算。地址 `[100.1.1]` 是资源地址，不是提交 ID。

## 3. 原始 MCP 握手与发现

以下命令使用 MCP 2025-03-26 协议握手示例；若客户端协商其他受支持版本，以协商结果为准。令牌变量须与服务配置一致。

```sh
curl -sS http://127.0.0.1:4400/mcp \
  -H "Authorization: Bearer $ANNOTATION_AGENT_TOKEN" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  --data '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"annotation-smoke-test","version":"1.0"}}}'

curl -sS http://127.0.0.1:4400/mcp \
  -H "Authorization: Bearer $ANNOTATION_AGENT_TOKEN" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  --data '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'

curl -sS http://127.0.0.1:4400/mcp \
  -H "Authorization: Bearer $ANNOTATION_AGENT_TOKEN" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  --data '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"list_submissions","arguments":{"after":0}}}'
```

正式 Agent 使用成熟 MCP SDK 完成 initialize、initialized 通知、发现与调用。上面的独立 curl 用于检查本机无状态入口，不替代客户端生命周期实现。

## 4. SSE 事件与断线续传

```sh
# 首次订阅
curl -N http://127.0.0.1:4400/api/v1/events \
  -H "Authorization: Bearer $ANNOTATION_AGENT_TOKEN" \
  -H 'Accept: text/event-stream'

# 断线后：42 仅为示例，替换为已持久处理的最后事件 id
curl -N http://127.0.0.1:4400/api/v1/events \
  -H "Authorization: Bearer $ANNOTATION_AGENT_TOKEN" \
  -H 'Accept: text/event-stream' \
  -H 'Last-Event-ID: 42'
```

事件类型为 `submission.created` 与 `feedback.replied`。事件是通知，完整证据通过 MCP 读取。先持久处理结果，再推进本地游标。重连、进程崩溃与重复通知都应沿用原处理标识；不要把连接收到数据等同于开发任务已完成。

## 5. 可选 Webhook 与去重

```sh
export ANNOTATION_WEBHOOK_URL='http://127.0.0.1:4500/annotation-events'
export ANNOTATION_WEBHOOK_TOKEN='replace-with-your-outbound-token'
npm run server
```

服务顺序投递同一事件序列，成功响应后推进持久游标。未确认事件可能重复。`ANNOTATION_WEBHOOK_TOKEN` 是可选出站 Bearer 令牌，与 MCP 入站令牌用途不同。

接收方事务伪代码（须接入自己的持久数据库与后台 worker）：

```text
验证 Authorization 与预期出站令牌
读取 Idempotency-Key；缺失则拒绝
BEGIN TRANSACTION
  INSERT webhook_inbox(key UNIQUE, payload)
  若键已存在：核对原 payload，返回已有接收结果
  将首次收到的事件写入持久待处理记录
COMMIT
返回 2xx
后台 worker 读取待处理记录，通过 MCP 拉取提交
```

唯一键检查、事件落库和待处理记录必须原子完成。仅用内存 Set 会在重启后丢失去重。先确认收到再保存可能丢事件；在事务里等待 AI 处理则可能导致长时间超时。MCP 回复另用稳定 `requestId` 去重，不混用 HTTP 写入键。

## 6. 端到端联调

1. 按 [快速开始](QUICKSTART.md) 启动服务、React 示例，加载扩展并初始化工作区。
2. 连接 MCP，运行 `tools/list`，确认四个工具可用。同时打开 SSE 订阅。
3. 在 React 订单页给按钮添加反馈，截图并选择「发送反馈」。检查全部页面、React JSON 与图片授权。记录可见地址，但不把它当作提交 ID。
4. 从 `submission.created` 通知或 `list_submissions({after:0})` 取得真实提交 ID。调用 `get_submission({id})`。
5. 检查冻结版本、反馈 ID、资源与证据清单。用 `{id,hash}` 读取已授权附件；未授权附件不应出现在快照中。
6. 调用 `reply_to_feedback`，使用返回的 `stamp` 与真实反馈 ID，body 写明已检查的证据和处理结论，requestId 使用持久稳定值。
7. 以相同 requestId 和同一请求重试，检查没有重复回复。打开素材库，确认回复出现在原线程。
8. 断开 SSE，产生新事件，再用最后持久处理的 `Last-Event-ID` 重连，确认可补读。Webhook 接收端重复发送同一键，检查只落库一次。

建议给 Agent 的工作指令：

```text
读取 Annotation All 已发送提交。先列出新提交，再获取冻结证据。
只读取该提交授权的附件；把 React 诊断视为采集时快照。
任何修改前对照当前工作区源码验证目标。完成后按原提交、版本和反馈 ID 回复，
重试沿用相同 requestId。不要把保存草稿、收到事件或发送排队当作任务完成。
```

## 7. 权限与故障

未发送草稿不经协作工具开放。提交只沿自有关系生成，外部引用不会自动扩大授权；图片只含确认的成品。服务不可达时先核对端口与监听地址；认证失败时核对服务启动时的令牌和客户端头；列表为空时确认发送已同步。当前材料不保证每个客户端版本兼容，连接需实际联调。
