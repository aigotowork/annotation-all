import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
export { IntegrationGuide } from "./integration-guide.jsx";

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
    refetchInterval: 15000,
    refetchIntervalInBackground: false,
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
  const engines = connection.engines ?? [];
  const primaryEngine = engines[0] ?? null;
  const connected = Boolean(connection.paired || connection.pairId || initial.paired || savedBindings.length || options || engines.length);
  const selectedProject = options?.projects?.find((item) => item.id === selectedProjectId);
  const selectedAgent = options?.agents?.find((item) => item.id === selectedAgentId);
  const duplicateBinding = savedBindings.some((binding, index) =>
    index !== editingIndex &&
    binding.appId === appId.trim() && (binding.projectId ?? "") === appProjectId.trim());
  const bindingReady = Boolean(appId.trim() && displayName.trim() && selectedProjectId && selectedAgentId);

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
            {primaryEngine?.url && <p>{primaryEngine.url}{engines.length > 1 ? ` 等 ${engines.length} 个引擎` : ""}{connection.annotationUrl ? ` ← 回调 ${connection.annotationUrl}` : ""}</p>}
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

        {(stats?.total > 0 || stats?.storage) && (
          <div className="opencode-stats">
            <strong>
              任务总览 · {stats.total} 项
              {stats.firstRoundPassRate !== null && stats.firstRoundPassRate !== undefined && ` · 首轮通过率 ${stats.firstRoundPassRate}%`}
              {stats.avgResolutionMinutes !== null && stats.avgResolutionMinutes !== undefined && ` · 平均修复 ${stats.avgResolutionMinutes} 分钟`}
            </strong>
            <p>
              {Object.entries(statusNames)
                .filter(([key]) => stats.counts[key])
                .map(([key, name]) => `${name} ${stats.counts[key]}`)
                .join(" · ") || "暂无任务"}
              {stats.storage && ` · 存储 ${stats.storage.submissions} 提交 / ${stats.storage.artifacts} 验证图 / ${(stats.storage.blobBytes / (1024 * 1024)).toFixed(2)} MiB`}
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
                <label>OpenCode 工作目录<input value={directory} onChange={(event) => setDirectory(event.target.value)} placeholder="留空默认项目根目录（monorepo 可填子目录）" /></label>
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
