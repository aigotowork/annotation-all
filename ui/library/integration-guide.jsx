import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, Check } from "lucide-react";
import { copyTextToClipboard } from "./clipboard.js";

async function fetchOverview() {
  const response = await fetch("/api/v1/opencode/overview");
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message ?? "无法读取接入诊断");
  return payload.value;
}

function CopySnippet({ title, description, code }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await copyTextToClipboard(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch { /* ignore */ }
  }
  return (
    <div className="console-card">
      <div className="opencode-row">
        <div>
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </div>
        <button type="button" className="catalog-button" onClick={() => void copy()}>
          {copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "已复制" : "复制代码"}
        </button>
      </div>
      <pre className="guide-code">{code}</pre>
    </div>
  );
}

function VisualReviewPromptCard({ serverOrigin }) {
  const [targetUrl, setTargetUrl] = useState("");
  const [focus, setFocus] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function copyPrompt() {
    setError("");
    try {
      const params = new URLSearchParams();
      if (targetUrl.trim()) params.set("url", targetUrl.trim());
      if (focus.trim()) params.set("focus", focus.trim());
      const response = await fetch(`/api/v1/agent/review-prompt?${params.toString()}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error?.message || "生成审查 Prompt 失败");
      await copyTextToClipboard(payload.value.prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      setError(err.message || "复制失败");
    }
  }

  return (
    <div className="console-card">
      <div className="opencode-row">
        <div>
          <h3>0. 一键生成页面视觉审查 Prompt（交给任意 Agent）</h3>
          <p>复制给 OpenCode / Claude Code / Cursor：Agent 将自动从 <code>{serverOrigin}/api/v1/agent/guides</code> 读取审查方法论与 <code>window.annotation</code> 规范，走查页面、脚本化标注截图并一键提交到控制中心。</p>
        </div>
        <button type="button" className="catalog-button catalog-primary" onClick={() => void copyPrompt()}>
          {copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "已复制审查 Prompt" : "复制审查 Prompt"}
        </button>
      </div>
      <div className="opencode-row">
        <label>
          目标页面 URL（可选）
          <input
            type="url"
            placeholder="http://192.168.10.4:5173/"
            value={targetUrl}
            onChange={(event) => setTargetUrl(event.target.value)}
          />
        </label>
        <label>
          额外关注点 / 项目说明（可选）
          <input
            type="text"
            placeholder="例如：重点检查弹窗交互、信息密度与暗色模式对比度"
            value={focus}
            onChange={(event) => setFocus(event.target.value)}
          />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function IntegrationGuide() {
  const diagnostics = useQuery({
    queryKey: ["opencode", "overview"],
    queryFn: fetchOverview,
    refetchInterval: 15000,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const pageIdentity = typeof window.appinfo === "object" && window.appinfo
    ? `${window.appinfo.displayName ?? window.appinfo.appId} · ${window.appinfo.appId}${window.appinfo.projectId ? `/${window.appinfo.projectId}` : ""}`
    : "未声明 window.appinfo";
  const paired = Boolean(diagnostics.data?.config?.paired);
  const boundCount = diagnostics.data?.bindings?.length ?? 0;
  const serverOrigin = diagnostics.data?.serverUrl || window.location.origin;
  const guidesUrl = diagnostics.data?.guidesUrl || `${serverOrigin}/api/v1/agent/guides`;

  const appinfoSnippet = `window.appinfo = {
  schemaVersion: 1,
  appId: "com.example.my-app",
  displayName: "我的 Web 应用",
  projectId: "", // 可选：区分 monorepo 子项目
};`;

  const cliSnippet = `# 一键启动控制中心（局域网访问）
npx annotation-all start --host 0.0.0.0 --port 4400

# 全链路健康体检 / 热备份 / 空间回收
npx annotation-all doctor --url ${serverOrigin}
npx annotation-all backup --out ./backups/annotation.sqlite
npx annotation-all gc

# 无扩展一键提交反馈（附本地截图）
npx annotation-all submit --url ${serverOrigin} --target http://127.0.0.1:5173/ --title "首页间距" --comment "按钮与标题间距过近" --screenshot ./shot.png`;

  const guidesSnippet = `# 零全局环境污染：无需向 ~/.config/opencode/skills 安装任何全局 Skill
# 所有规范与类型契约均由本机服务按需托管，可随服务迁移到任意机器：
curl -sS ${guidesUrl}
curl -sS ${guidesUrl}/resolver.md       # Agent 接单修复与回写规范
curl -sS ${guidesUrl}/operator.md       # window.annotation 浏览器操作契约
curl -sS ${guidesUrl}/visual-review.md  # 视觉/UX 审查与聚合方法论
curl -sS ${guidesUrl}/onboarding.md     # 新项目接入指南
curl -sS ${guidesUrl}/page-api.d.ts     # window.annotation TypeScript 定义
curl -sS ${guidesUrl}/inspect.js        # 无扩展 DOM + React Fiber 采集脚本`;

  const pluginSnippet = `// 可选增强：仅在希望 OpenCode 提供原生 annotation_* 工具时配置
// 不安装插件也能通过派发 Prompt 中的 HTTP 能力链接完成全部流程
{
  "plugins": ["/绝对路径/annotation-all/opencode-plugin"]
}`;

  const pageApiSnippet = `// 浏览器 Agent 操作页面前先暂停标注层，避免覆盖层拦截点击：
window.annotation?.toolbar.setPaused(true);
// 校验当前页面声明的应用身份：
console.log(window.annotation?.session.state.appinfo);
// 添加一条结构化反馈、截图并直接提交：
window.annotation?.feedback.add("button.primary", "检查按钮间距与焦点状态");
await window.annotation?.images.capture();
const receipt = await window.annotation?.session.submit();`;

  return (
    <section className="console-section opencode-settings">
      <header className="console-card-header">
        <div>
          <h2>接入与诊断</h2>
          <p>零全局 Skill 污染：通过服务自托管指南、半结构化任务包与页面对象 API 驱动任意 Coding Agent。</p>
        </div>
      </header>
      <section className="console-card diagnostic-card" aria-label="实时接入诊断" aria-busy={diagnostics.isFetching}>
        <h3>实时诊断</h3>
        {diagnostics.isError ? <p role="alert">诊断暂不可用：{diagnostics.error.message}</p> : (
          <dl className="diagnostic-list">
            <div><dt>当前页面</dt><dd>{pageIdentity}</dd></div>
            <div><dt>OpenCode</dt><dd><span className={`diagnostic-dot ${paired ? "is-ready" : ""}`} />{diagnostics.isPending ? "正在检查" : paired ? "已配对" : "未配对"}</dd></div>
            <div><dt>应用绑定</dt><dd>{diagnostics.isPending ? "正在读取" : `${boundCount} 个`}</dd></div>
            <div><dt>自托管指南</dt><dd><code>{guidesUrl}</code></dd></div>
          </dl>
        )}
      </section>
      <VisualReviewPromptCard serverOrigin={serverOrigin} />
      <CopySnippet
        title="1. 前端页面声明稳定身份（window.appinfo）"
        description="在页面入口脚本执行，随机开发端口与 URL 不影响应用路由。"
        code={appinfoSnippet}
      />
      <CopySnippet
        title="2. 服务自托管 Agent 指南（零全局污染）"
        description="派发给 OpenCode 或复制给外部 Agent（Claude Code / Cursor / Codex）的任务包均自带完整工作流与以下按需指南地址，无需修改全局 Skill 配置。"
        code={guidesSnippet}
      />
      <CopySnippet
        title="3. OpenCode 原生插件（可选增强）"
        description="启用后注册 annotation_get_task / download_attachment / report_progress / upload_artifact / submit_report 五个结构化工具；未启用时自动通过标准 HTTP 能力链接闭环。"
        code={pluginSnippet}
      />
      <CopySnippet
        title="4. 浏览器页面 API（Agent-as-Operator）"
        description="完整 TypeScript 契约可通过 /api/v1/agent/guides/page-api.d.ts 获取；统一目标与 Canvas 扩展契约见 target-contract.md。"
        code={pageApiSnippet}
      />
      <CopySnippet
        title="5. 命令行工具（启动 / 体检 / 提单 / 运维）"
        description="零外部依赖 CLI，60 秒完成服务启动、全链路诊断、无扩展提单与 SQLite 备份清理。"
        code={cliSnippet}
      />
    </section>
  );
}
