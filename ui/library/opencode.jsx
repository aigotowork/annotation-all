import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Check } from "lucide-react";
import { copyTextToClipboard } from "./clipboard.js";

async function request(path, body, method = body === undefined ? "GET" : "POST") {
  const response = await fetch(`/api/v1/opencode/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message ?? "OpenCode 请求失败");
  return payload.value;
}

function preferredAgent(agents, previous) {
  return agents.find((item) => item.id === previous) ?? agents.find((item) => item.id === "build") ?? agents[0];
}

const statusNames = {
  unbound: "未绑定",
  queued: "排队",
  dispatched: "已投递",
  running: "处理中",
  blocked: "需补充",
  review: "待审查",
  failed: "失败",
  resolved: "已解决",
};

export function RoutingConsole({ prefillApp = null, onClearPrefill }) {
  const cache = useQueryClient();
  const overview = useQuery({
    queryKey: ["opencode", "overview"],
    queryFn: () => request("overview"),
    refetchInterval: 5000,
    gcTime: 0,
  });
  if (overview.isPending) return <section className="console-section"><p role="status">正在读取控制中心配置…</p></section>;
  if (overview.error) return <section className="console-section"><p role="alert">{overview.error.message}</p></section>;
  const { config, stats, bindings, discoveredApps } = overview.data;
  return (
    <section className="console-section">
      <OpenCodeForm
        initial={config}
        stats={stats}
        bindings={bindings}
        discoveredApps={discoveredApps}
        prefillApp={prefillApp}
        onClearPrefill={onClearPrefill}
        onConnect={(body) => request("pair", body)}
        onAddEngine={async (body) => {
          const next = await request("engines", body, "POST");
          await cache.invalidateQueries({ queryKey: ["opencode"] });
          return next;
        }}
        onRemoveEngine={async (id) => {
          const next = await request(`engines/${encodeURIComponent(id)}`, undefined, "DELETE");
          await cache.invalidateQueries({ queryKey: ["opencode"] });
          await cache.invalidateQueries({ queryKey: ["catalog"] });
          return next;
        }}
        onDiscover={(body) => request("test", body)}
        onAgents={(body) => request("agents", body)}
        onSave={async (body) => {
          await request("config", body, "PUT");
          await cache.invalidateQueries({ queryKey: ["opencode"] });
          await cache.invalidateQueries({ queryKey: ["catalog"] });
        }}
        onSaveBindings={async (body) => {
          await request("bindings", body, "PUT");
          await cache.invalidateQueries({ queryKey: ["opencode"] });
          await cache.invalidateQueries({ queryKey: ["catalog"] });
        }}
      />
    </section>
  );
}

export function OpenCodeForm({
  initial,
  stats,
  bindings,
  discoveredApps = /** @type {any[]} */ ([]),
  prefillApp = /** @type {any} */ (null),
  onClearPrefill = /** @type {(() => void) | undefined} */ (undefined),
  onConnect,
  onAddEngine = /** @type {((body: Record<string, unknown>) => Promise<any>) | undefined} */ (undefined),
  onRemoveEngine = /** @type {((id: string) => Promise<any>) | undefined} */ (undefined),
  onDiscover,
  onAgents,
  onSave,
  onSaveBindings,
  onClose = /** @type {(() => void) | undefined} */ (undefined),
}) {
  const [connection, setConnection] = useState(initial);
  const [savedBindings, setSavedBindings] = useState(() => [...(bindings ?? [])]);
  const [options, setOptions] = useState(null);
  const [editing, setEditing] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);
  const [selectedEngineId, setSelectedEngineId] = useState(() => initial?.engines?.[0]?.id ?? "default");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [link, setLink] = useState("");
  const [engineName, setEngineName] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [appId, setAppId] = useState("");
  const [appProjectId, setAppProjectId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [directory, setDirectory] = useState("");

  useEffect(() => {
    setConnection(initial);
    setSavedBindings([...(bindings ?? [])]);
  }, [initial, bindings]);

  useEffect(() => {
    if (!prefillApp?.appId) return;
    setAppId(prefillApp.appId);
    setAppProjectId(prefillApp.projectId ?? "");
    setDisplayName(prefillApp.displayName ?? prefillApp.appId);
    if (connected && !editing) void startAddBinding();
    onClearPrefill?.();
  }, [prefillApp]);

  const busy = Boolean(pending);
  const engines = connection.engines?.length
    ? connection.engines
    : connection.url
      ? [{ id: "default", name: connection.url, url: connection.url, paired: Boolean(connection.paired) }]
      : [];
  const connected = Boolean(connection.paired || connection.pairId || initial.paired || savedBindings.length || options || engines.length);
  const selectedProject = options?.projects?.find((item) => item.id === selectedProjectId);
  const selectedAgent = options?.agents?.find((item) => item.id === selectedAgentId);
  const duplicateBinding = savedBindings.some((binding, index) =>
    index !== editingIndex &&
    binding.appId === appId.trim() && (binding.projectId ?? "") === appProjectId.trim());
  const bindingReady = Boolean(appId.trim() && displayName.trim() && directory.trim() && selectedProjectId && selectedAgentId);

  async function run(label, operation) {
    setPending(label);
    setError("");
    setNotice("");
    try { await operation(); }
    catch (problem) { setError(problem.message); }
    finally { setPending(""); }
  }

  function applyDiscovery(result, pairId) {
    setOptions(result);
    const project = result.projects.find((item) => item.id === result.projectId) ?? (result.projects.length === 1 ? result.projects[0] : null);
    const agent = preferredAgent(result.agents ?? []);
    setSelectedProjectId(project?.id ?? "");
    setSelectedAgentId(agent?.id ?? "");
    if (pairId !== undefined) setConnection((current) => ({ ...current, pairId, paired: false }));
  }

  function connect(body) {
    return run("正在连接 OpenCode…", async () => {
      const result = await onConnect(body);
      setLink("");
      if (onAddEngine && connected && engines.length > 0 && !body.replaceDefault) {
        const updated = await onAddEngine({ pairId: result.pairId, name: engineName.trim() || undefined });
        setConnection(updated);
        setEngineName("");
        const newest = updated.engines?.at(-1);
        if (newest) setSelectedEngineId(newest.id);
        applyDiscovery(result);
        setEditing(true);
        setNotice("已新增 OpenCode 引擎，可在下方为应用指定该引擎。");
        return;
      }
      applyDiscovery(result, result.pairId);
      setEditing(true);
      setNotice("OpenCode 已配对，请登记应用绑定并开启自动处理。");
    });
  }

  function chooseEngine(nextEngineId) {
    setSelectedEngineId(nextEngineId);
    setSelectedProjectId("");
    setSelectedAgentId("");
    setOptions(null);
    if (!nextEngineId) return;
    return run("正在切换 OpenCode 引擎并读取项目…", async () => {
      const result = await onDiscover({ paired: true, engineId: nextEngineId });
      const agents = result.agents?.length
        ? result.agents
        : (result.projectId ? await onAgents({ paired: true, engineId: nextEngineId, projectId: result.projectId }) : []);
      applyDiscovery({ ...result, agents });
    });
  }

  function startAddBinding(prefill) {
    setEditingIndex(null);
    if (prefill) {
      setAppId(prefill.appId ?? "");
      setAppProjectId(prefill.projectId ?? "");
      setDisplayName(prefill.displayName ?? "");
      setDirectory("");
    }
    return run("正在读取项目…", async () => {
      if (!options) {
        const result = await onDiscover({ pairId: connection.pairId, paired: Boolean(connection.paired || initial.paired) });
        const agents = result.agents?.length ? result.agents : (result.projectId ? await onAgents({ pairId: connection.pairId, paired: true, projectId: result.projectId }) : []);
        applyDiscovery({ ...result, agents });
      }
      setEditing(true);
    });
  }

  function startEditBinding(binding, index) {
    setEditingIndex(index);
    setAppId(binding.appId ?? "");
    setAppProjectId(binding.projectId ?? "");
    setDisplayName(binding.displayName ?? "");
    setDirectory(binding.workingDirectory ?? "");
    return run("正在读取项目与 Agent…", async () => {
      const discovered = options ?? await onDiscover({ pairId: connection.pairId, paired: Boolean(connection.paired || initial.paired) });
      const projectId = binding.openCodeProjectId || discovered.projectId || "";
      const agents = projectId
        ? await onAgents({ pairId: connection.pairId, paired: Boolean(connection.paired || initial.paired), projectId })
        : [];
      setOptions({ ...discovered, agents });
      setSelectedProjectId(projectId);
      setSelectedAgentId(preferredAgent(agents, binding.agentId)?.id ?? "");
      setEditing(true);
    });
  }

  function chooseProject(projectId) {
    setSelectedProjectId(projectId);
    setSelectedAgentId("");
    setOptions((current) => (current ? { ...current, agents: [] } : current));
    if (!projectId) return;
    return run("正在读取可用的 Agent…", async () => {
      const agents = await onAgents({
        pairId: connection.pairId,
        paired: Boolean(connection.paired || initial.paired),
        engineId: selectedEngineId || undefined,
        projectId,
      });
      const agent = preferredAgent(agents);
      setOptions((current) => (current ? { ...current, agents } : current));
      setSelectedAgentId(agent?.id ?? "");
    });
  }

  function toggleEnabled(nextEnabled) {
    return run(nextEnabled ? "正在开启自动处理…" : "正在关闭自动处理…", async () => {
      await onSave({ pairId: connection.pairId, paired: Boolean(connection.paired || initial.paired), enabled: nextEnabled });
      setConnection((current) => ({ ...current, enabled: nextEnabled, pairId: undefined, paired: true }));
      setNotice(nextEnabled ? "自动处理已开启" : "自动处理已关闭");
      onClose?.();
    });
  }

  function saveBinding() {
    return run("正在验证并保存项目绑定…", async () => {
      const binding = {
        appId: appId.trim(),
        projectId: appProjectId.trim(),
        displayName: displayName.trim(),
        ...(selectedEngineId && { engineId: selectedEngineId }),
        openCodeProjectId: selectedProjectId,
        agentId: selectedAgentId,
        workingDirectory: directory.trim(),
        projectName: selectedProject?.name ?? selectedProjectId,
        agentName: selectedAgent?.name ?? selectedAgentId,
      };
      const nextBindings = editingIndex !== null
        ? savedBindings.map((item, idx) => (idx === editingIndex ? binding : item))
        : [...savedBindings, binding];
      await onSaveBindings({ pairId: connection.pairId, bindings: nextBindings });
      setSavedBindings(nextBindings);
      setConnection((current) => ({ ...current, pairId: undefined, paired: true }));
      setEditingIndex(null);
      setAppId("");
      setAppProjectId("");
      setDisplayName("");
      setDirectory("");
      setNotice(editingIndex !== null ? "绑定已更新" : "绑定验证成功");
    });
  }

  return (
    <section className="opencode-settings" aria-busy={busy}>
      <header className="console-card-header">
        <div>
          <h2>OpenCode 连接与路由</h2>
          <p>按页面的 <code>window.appinfo</code> 稳定身份将反馈自动派发到绑定的 OpenCode 项目、目录与主控 Agent。</p>
        </div>
        <span className={`task-pill ${connection.enabled ? "task-pill-success" : "task-pill-neutral"}`}>
          自动处理{connection.enabled ? "已开启" : "已关闭"}
        </span>
      </header>

      <div className="console-card">
        <div className="opencode-row">
          <div>
            <strong>{connected ? "OpenCode 已配对" : "尚未连接 OpenCode"}</strong>
            {connection.url && <p>{connection.url}{connection.annotationUrl ? ` ← 回调 ${connection.annotationUrl}` : ""}</p>}
          </div>
          <div className="opencode-actions">
            {!connected ? (
              <button type="button" className="catalog-button catalog-primary" disabled={busy} onClick={() => connect({ local: true })}>
                连接本机 OpenCode
              </button>
            ) : (
              <>
                <button type="button" className="catalog-button" disabled={busy} onClick={() => startAddBinding()}>
                  添加应用绑定
                </button>
                <button
                  type="button"
                  className={connection.enabled ? "catalog-button" : "catalog-button catalog-primary"}
                  disabled={busy || (!connection.enabled && !savedBindings.length)}
                  onClick={() => toggleEnabled(!connection.enabled)}
                >
                  {connection.enabled ? "关闭自动处理" : "开启自动处理"}
                </button>
              </>
            )}
          </div>
        </div>

        {stats?.total > 0 && (
          <div className="opencode-stats">
            <strong>任务总览 · {stats.total} 项</strong>
            <p>
              {Object.entries(statusNames)
                .filter(([key]) => stats.counts[key])
                .map(([key, name]) => `${name} ${stats.counts[key]}`)
                .join(" · ")}
            </p>
          </div>
        )}

        {engines.length > 0 && (
          <div className="opencode-bindings" style={{ paddingBottom: 0 }}>
            <h3>已注册的 OpenCode 引擎（{engines.length}）</h3>
            {engines.map((eng) => (
              <div className="opencode-row binding-item" key={eng.id}>
                <div>
                  <strong>{eng.name}</strong>
                  <p className="binding-route">{eng.url} · ID: {eng.id}</p>
                </div>
                {onRemoveEngine && engines.length > 1 && (
                  <button
                    type="button"
                    className="catalog-button"
                    disabled={busy}
                    onClick={() => run("正在移除引擎…", async () => {
                      const updated = await onRemoveEngine(eng.id);
                      setConnection(updated);
                      setSavedBindings(updated.bindings ?? []);
                      setNotice("已移除 OpenCode 引擎");
                    })}
                  >
                    移除引擎
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <details className="opencode-pair" key={connected ? "paired" : "initial"}>
          <summary>{connected ? "添加或重新配对 OpenCode 引擎" : "使用配对链接"}</summary>
          <p>在任意局域网开发机运行 <code>opencode pair</code>，复制一次性链接粘贴到这里即可注册为可用引擎（5 分钟内有效）。</p>
          <div className="opencode-row">
            {connected && (
              <label>
                引擎名称（可选）
                <input
                  type="text"
                  placeholder="例如：我的 MacBook / 前端工作站"
                  value={engineName}
                  disabled={busy}
                  onChange={(event) => setEngineName(event.target.value)}
                />
              </label>
            )}
            <label>
              配对链接
              <input
                type="password"
                autoComplete="off"
                placeholder="粘贴一次性链接"
                value={link}
                disabled={busy}
                onChange={(event) => setLink(event.target.value)}
              />
            </label>
            <button type="button" className="catalog-button" disabled={busy || !link.trim()} onClick={() => connect({ link: link.trim() })}>
              配对
            </button>
          </div>
          {connected && (
            <button type="button" className="catalog-button" disabled={busy} onClick={() => connect({ local: true })}>
              连接本机 OpenCode
            </button>
          )}
        </details>
      </div>

      {discoveredApps.length > 0 && (
        <div className="console-card">
          <h3>发现的未绑定应用</h3>
          <p>近期提交中检测到以下 <code>window.appinfo</code>，点击一键填入绑定表单：</p>
          {discoveredApps.map((item) => (
            <div className="opencode-row" key={`${item.appId}/${item.projectId}`}>
              <div>
                <strong>{item.displayName}</strong>
                <p><code>{item.appId}{item.projectId && `/${item.projectId}`}</code> · {item.submissions} 次提交</p>
              </div>
              <button type="button" className="catalog-button" disabled={busy || !connected} onClick={() => startAddBinding(item)}>
                一键填入绑定
              </button>
            </div>
          ))}
        </div>
      )}

      <section className="console-card opencode-bindings" aria-label="appinfo 项目绑定">
        <h3>已绑定的页面应用（{savedBindings.length}）</h3>
        <p>开发端口和页面 URL 不参与匹配；未绑定或未声明身份的提交会标记为「未绑定」。</p>
        {savedBindings.length === 0 && <p>暂无绑定。请先连接 OpenCode 并添加应用绑定。</p>}
        {savedBindings.map((binding, index) => (
          <div className="opencode-row binding-item" key={`${binding.appId}/${binding.projectId}`}>
            <div>
              <strong>{binding.displayName} · {binding.appId}{binding.projectId && `/${binding.projectId}`}</strong>
              <p className="binding-route">
                {binding.engineName && `${binding.engineName} · `}
                {binding.projectName} · {binding.agentName} · {binding.workingDirectory}
              </p>
            </div>
            <div className="opencode-actions">
              <button
                type="button"
                className="catalog-button"
                disabled={busy}
                onClick={() => void startEditBinding(binding, index)}
              >
                编辑
              </button>
              <button
                type="button"
                className="catalog-button"
                disabled={busy}
                onClick={() => run("正在移除绑定…", async () => {
                  const next = savedBindings.filter((_, row) => row !== index);
                  await onSaveBindings({ bindings: next });
                  setSavedBindings(next);
                  if (editingIndex === index) setEditingIndex(null);
                  setNotice("已移除绑定");
                })}
              >
                移除
              </button>
            </div>
          </div>
        ))}

        {editing && options && (
          options.projects.length ? (
            <div className="binding-form">
              <div className="opencode-row">
                {engines.length > 1 && (
                  <label>
                    OpenCode 引擎
                    <select value={selectedEngineId} disabled={busy} onChange={(event) => chooseEngine(event.target.value)}>
                      {engines.map((eng) => <option key={eng.id} value={eng.id}>{eng.name} ({eng.url})</option>)}
                    </select>
                  </label>
                )}
                <label>
                  OpenCode 项目
                  <select value={selectedProjectId} disabled={busy} onChange={(event) => chooseProject(event.target.value)}>
                    <option value="">选择项目</option>
                    {options.projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <label>
                  主控 Agent
                  <select value={selectedAgentId} disabled={busy || !options.agents.length} onChange={(event) => setSelectedAgentId(event.target.value)}>
                    {!options.agents.length && (
                      <option value="">{selectedProjectId && !busy ? "没有可用的 Agent" : "请先选择项目"}</option>
                    )}
                    {options.agents.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
              </div>
              <div className="opencode-row">
                <label>appId<input value={appId} onChange={(event) => setAppId(event.target.value)} placeholder="com.example.storefront" /></label>
                <label>子项目 ID<input value={appProjectId} onChange={(event) => setAppProjectId(event.target.value)} placeholder="可留空" /></label>
                <label>页面项目名称<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Storefront" /></label>
                <label>OpenCode 工作目录<input value={directory} onChange={(event) => setDirectory(event.target.value)} placeholder="/workspace/repo/apps/storefront" /></label>
              </div>
              <div className="opencode-actions">
                <button
                  type="button"
                  className="catalog-button catalog-primary"
                  disabled={!bindingReady || duplicateBinding || busy}
                  onClick={saveBinding}
                >
                  {editingIndex !== null ? "验证并更新绑定" : "验证并添加绑定"}
                </button>
                <button type="button" className="catalog-button" disabled={busy} onClick={() => { setEditing(false); setEditingIndex(null); }}>收起</button>
              </div>
            </div>
          ) : <p role="status">未找到项目。请先在 OpenCode 中打开项目，再重新连接。</p>
        )}
      </section>

      {pending && <p role="status">{pending}</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {onClose && (
        <footer>
          <button type="button" className="catalog-button" onClick={onClose} disabled={busy}>关闭</button>
        </footer>
      )}
    </section>
  );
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
    queryFn: () => request("overview"),
    refetchInterval: 5000,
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
node bin/annotation-all.mjs start --host 0.0.0.0 --port 4400

# 全链路健康体检（Node / 服务 / OpenCode 配对 / 绑定目录 / 自托管指南）
node bin/annotation-all.mjs doctor --url ${serverOrigin}

# 生成前端 window.appinfo 片段 / 自动绑定当前仓库
node bin/annotation-all.mjs init --app-id com.example.my-app --name "我的 Web 应用"
node bin/annotation-all.mjs bind --app-id com.example.my-app --name "我的 Web 应用" --url ${serverOrigin}`;

  const guidesSnippet = `# 零全局环境污染：无需向 ~/.config/opencode/skills 安装任何全局 Skill
# 所有规范与类型契约均由本机服务按需托管，可随服务迁移到任意机器：
curl -sS ${guidesUrl}
curl -sS ${guidesUrl}/resolver.md       # Agent 接单修复与回写规范
curl -sS ${guidesUrl}/operator.md       # window.annotation 浏览器操作契约
curl -sS ${guidesUrl}/visual-review.md  # 视觉/UX 审查与聚合方法论
curl -sS ${guidesUrl}/onboarding.md     # 新项目接入指南
curl -sS ${guidesUrl}/page-api.d.ts     # window.annotation TypeScript 定义`;

  const pluginSnippet = `// 可选增强：仅在希望 OpenCode 提供原生 annotation_* 工具时配置
// 不安装插件也能通过派发 Prompt 中的 HTTP 能力链接完成全部流程
{
  "plugins": ["/绝对路径/annotation-all/opencode-plugin"]
}`;

  const pageApiSnippet = `// 浏览器 Agent 操作页面前先暂停标注层，避免覆盖层拦截点击：
window.annotation?.toolbar.setPaused(true);
// 校验当前页面声明的应用身份：
console.log(window.annotation?.session.state.appinfo);
// 添加一条结构化反馈并输出 Markdown：
window.annotation?.feedback.add("button.primary", "检查按钮间距与焦点状态");
const md = await window.annotation?.feedback.format();`;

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
        description="启用后注册 annotation_get_task / download_attachment / report_progress / submit_report 四个结构化工具；未启用时自动通过标准 HTTP 能力链接闭环。"
        code={pluginSnippet}
      />
      <CopySnippet
        title="4. 浏览器页面 API（Agent-as-Operator）"
        description="完整 TypeScript 契约可通过 /api/v1/agent/guides/page-api.d.ts 获取；统一目标与 Canvas 扩展契约见 target-contract.md。"
        code={pageApiSnippet}
      />
      <CopySnippet
        title="5. 命令行工具（启动 / 体检 / 绑定）"
        description="零外部依赖 CLI，60 秒完成服务启动、全链路诊断与新项目路由绑定。"
        code={cliSnippet}
      />
    </section>
  );
}
