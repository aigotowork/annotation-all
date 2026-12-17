import { isIPv4 } from "node:net";
import { execFile } from "node:child_process";
import { posix, win32 } from "node:path";
import { promisify } from "node:util";
import { networkInterfaces } from "node:os";
import { randomId } from "../extension/domain/random-id.js";
import { ApplicationIdentity } from "../extension/domain/application-identity.js";
import { Submission, SubmissionError } from "./submission.mjs";
import { OpenCodeClient } from "./opencode.mjs";
import { agentGuideCatalog } from "./agent-guide.mjs";
import { AgentTaskPrompt } from "./agent-prompt.mjs";

function invalid(message) {
  throw new SubmissionError(400, "BAD_CONFIGURATION", message);
}

export function lanAddress(ip) {
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
}

function isLocalHost(host) {
  return host === "127.0.0.1" || lanAddress(host);
}

function endpoint(value, label, { allowLoopback = true } = {}) {
  const url = typeof value === "string" && URL.parse(value.trim());
  const validHost = url && (allowLoopback ? isLocalHost(url.hostname) : lanAddress(url.hostname));
  if (!url || !["http:", "https:"].includes(url.protocol) || !validHost ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    invalid(`${label} 请填写有效的本机或局域网地址和端口，例如 http://192.168.10.4:4400`);
  }
  return url.origin;
}

const localAddresses = () => Object.values(networkInterfaces()).flat().map((item) => item.address);
const localRequest = (request) => {
  const remote = request.socket.remoteAddress.replace(/^::ffff:/, "");
  return remote === "127.0.0.1" || remote === "::1" || localAddresses().includes(remote);
};

async function localPairLink(request) {
  if (!localRequest(request)) invalid("请在运行 OpenCode 的电脑上连接，或粘贴局域网配对链接。");
  const run = promisify(execFile);
  const bin = process.env.OPENCODE_BIN || (process.platform === "win32" ? "opencode.exe" : "opencode");
  try {
    const { stdout } = await run(bin, ["pair"], { timeout: 10000 });
    const matched = stdout.match(/https?:\/\/[^\s]+\/auth\/connect\/[\w-]+/)?.[0];
    if (!matched) invalid("本机 opencode pair 未返回有效配对链接。");
    return matched;
  } catch (error) {
    if (error instanceof SubmissionError) throw error;
    invalid("未找到本机 OpenCode。请确认 opencode 已在 PATH 中且正在运行，或改用配对链接。");
  }
}

function pairUrl(input, request) {
  const link = typeof input === "string" && URL.parse(input.trim());
  if (!link || !["http:", "https:"].includes(link.protocol) || link.username || link.password || link.search || link.hash ||
      !/^\/auth\/connect\/[\w-]{1,512}$/.test(link.pathname) ||
      !(lanAddress(link.hostname) || (link.hostname === "127.0.0.1" && localRequest(request)))) {
    invalid("请粘贴 opencode pair 生成的完整本机或局域网链接。");
  }
  return link;
}

function publicConfig({ enabled, url, annotationUrl, bindings = [], token, engines = [] }) {
  const publicEngines = engines.map(({ id, name, url: engineUrl, token: engineToken }) => ({
    id,
    name,
    url: engineUrl,
    paired: Boolean(engineToken),
  }));
  return {
    enabled: Boolean(enabled),
    url: url ?? "",
    annotationUrl: annotationUrl ?? "",
    bindings,
    ...(publicEngines.length && { engines: publicEngines }),
    ...((token || publicEngines.some((item) => item.paired)) && { paired: true }),
  };
}

function upsertEngine(engines, connection, { id, name } = {}) {
  const list = [...(engines ?? [])];
  const hostLabel = URL.parse(connection.url)?.host || "OpenCode";
  const existingIndex = id
    ? list.findIndex((item) => item.id === id)
    : list.findIndex((item) => item.url === connection.url);
  const next = {
    id: existingIndex >= 0 ? list[existingIndex].id : (id || (list.length === 0 ? "default" : `eng_${randomId().slice(0, 8)}`)),
    name: (typeof name === "string" && name.trim()) || (existingIndex >= 0 ? list[existingIndex].name : hostLabel),
    url: connection.url,
    token: connection.token,
  };
  if (existingIndex >= 0) list[existingIndex] = next;
  else list.push(next);
  return { engines: list, engine: next };
}

function resolveEngine(config, engineId) {
  const engines = config.engines ?? [];
  if (engineId) {
    const found = engines.find((item) => item.id === engineId);
    if (!found) invalid("找不到指定的 OpenCode 引擎");
    return found;
  }
  if (engines.length) return engines[0];
  if (config.url && config.token) return { id: "default", name: URL.parse(config.url)?.host || "OpenCode", url: config.url, token: config.token };
  return null;
}

function clientFor({ url, token }) {
  return new OpenCodeClient({ baseUrl: url, token });
}

function defaultAnnotationUrl(request, openCodeUrl) {
  const requestHost = request.headers.host?.split(":")[0];
  const port = request.socket.localPort;
  const openCodeHost = openCodeUrl ? URL.parse(openCodeUrl)?.hostname : null;
  const listener = request.socket.server.address();
  const sameMachine = !openCodeHost || openCodeHost === "127.0.0.1" || localAddresses().includes(openCodeHost);
  if (lanAddress(requestHost)) return `http://${requestHost}:${port}`;
  if (sameMachine) {
    const lanIp = localAddresses().find((addr) => lanAddress(addr));
    if (lanIp && ["0.0.0.0", "::", lanIp].includes(listener.address)) return `http://${lanIp}:${port}`;
    return `http://127.0.0.1:${port}`;
  }
  invalid("OpenCode 位于其他设备，请用局域网地址打开控制中心，并以 HOST=0.0.0.0 启动服务。");
}

function checkListener(annotationUrl, listener, openCodeUrl) {
  const local = new URL(annotationUrl);
  const isLoopback = local.hostname === "127.0.0.1";
  const openCodeHost = openCodeUrl ? URL.parse(openCodeUrl)?.hostname : null;
  const remoteOpenCode = openCodeHost && openCodeHost !== "127.0.0.1" && !localAddresses().includes(openCodeHost);
  if (remoteOpenCode && isLoopback) {
    invalid("OpenCode 位于其他设备，Annotation All 回调地址需指向本机局域网 IP（请以 HOST=0.0.0.0 启动服务）");
  }
  const boundToAddress = ["0.0.0.0", "::", local.hostname].includes(listener.address);
  const validInterface = isLoopback || localAddresses().includes(local.hostname);
  if (local.protocol !== "http:" || Number(local.port || 80) !== listener.port || !boundToAddress || !validInterface) {
    invalid("Annotation All 地址需指向此服务的监听 IP 和端口。局域网访问请使用 HOST=0.0.0.0 启动服务");
  }
}

async function discover(connection, projectId) {
  const client = clientFor(connection);
  const [info, projects] = await Promise.all([client.getInfo(), client.projects()]);
  const current = projects.find((item) => item.id === projectId) ?? projects.find((item) => item.canonical === process.cwd());
  const selected = current ?? (projects.length === 1 ? projects[0] : null);
  const agents = selected ? await client.agents(selected) : [];
  return {
    version: info.version,
    projects: projects.map(({ id, name }) => ({ id, name })),
    projectId: selected?.id ?? "",
    agents,
  };
}

async function destination(client, config) {
  const project = await client.project(config.openCodeProjectId);
  const paths = project.canonical.startsWith("/") ? posix : win32;
  const directory = config.workingDirectory || project.canonical;
  if (typeof directory !== "string" || !paths.isAbsolute(directory) || /[\x00-\x1f]/.test(directory)) {
    invalid("工作目录必须是绝对路径");
  }
  const normalized = paths.normalize(directory);
  const relative = paths.relative(project.canonical, normalized);
  if (relative === ".." || relative.startsWith(`..${paths.sep}`) || paths.isAbsolute(relative)) {
    invalid("工作目录必须位于所选 OpenCode 项目目录内");
  }
  const target = { ...project, canonical: normalized };
  const agents = await client.agents(target);
  const agent = agents.find((item) => item.id === config.agentId);
  if (!agent) invalid("请选择该项目可用的主控 Agent");
  return { projectName: project.name, workingDirectory: normalized, agentName: agent.name };
}

async function validateBindings(config, list) {
  if (!Array.isArray(list) || list.length > 100) invalid("请提供有效的项目绑定列表");
  const checked = [];
  const keys = new Set();
  for (const binding of list) {
    if (!binding || typeof binding.openCodeProjectId !== "string" || typeof binding.agentId !== "string" ||
        typeof binding.workingDirectory !== "string") {
      invalid("项目绑定字段无效");
    }
    let identity;
    try { identity = new ApplicationIdentity({ ...binding, schemaVersion: 1 }); }
    catch (error) { invalid(error.message); }
    if (keys.has(identity.key)) invalid("同一 appId 和子项目只能绑定一次");
    keys.add(identity.key);
    const engine = resolveEngine(config, binding.engineId);
    if (!engine?.url || !engine?.token) invalid("请先连接并配对 OpenCode 引擎");
    let resolved;
    try {
      resolved = await destination(clientFor(engine), binding);
    } catch (error) {
      const label = `${identity.displayName} (${identity.appId}${identity.projectId ? `/${identity.projectId}` : ""})`;
      if (error instanceof SubmissionError) invalid(`应用「${label}」绑定无效：${error.message}`);
      throw error;
    }
    checked.push({
      appId: identity.appId,
      projectId: identity.projectId,
      displayName: identity.displayName,
      engineId: engine.id,
      engineName: engine.name,
      openCodeProjectId: binding.openCodeProjectId,
      projectName: resolved.projectName,
      workingDirectory: resolved.workingDirectory,
      agentId: binding.agentId,
      agentName: resolved.agentName,
    });
  }
  return checked;
}

async function configuration(body, request, connection) {
  if (typeof body?.enabled !== "boolean") invalid("请明确是否启用 OpenCode");
  const bindings = Array.isArray(body.bindings) ? body.bindings : connection.bindings ?? [];
  const engines = Array.isArray(connection.engines) ? connection.engines : [];
  const primary = engines[0] ?? (connection.url && connection.token ? { id: "default", name: URL.parse(connection.url)?.host || "OpenCode", url: connection.url, token: connection.token } : null);
  const annotationUrl = body.annotationUrl
    ? endpoint(body.annotationUrl, "Annotation All")
    : body.enabled ? defaultAnnotationUrl(request, primary?.url ?? connection.url) : (connection.annotationUrl ?? "");
  const config = {
    enabled: body.enabled,
    url: primary?.url ?? connection.url ?? "",
    token: primary?.token ?? connection.token ?? "",
    annotationUrl,
    engines: engines.length ? engines : (primary ? [primary] : []),
    bindings,
  };
  if (!config.enabled) return config;
  if (!config.engines.length) invalid("请先连接并配对 OpenCode");
  for (const eng of config.engines) {
    checkListener(config.annotationUrl, request.socket.server.address(), eng.url);
  }
  config.bindings = await validateBindings(config, config.bindings);
  return config;
}

export class PendingPairs {
  #pairs = new Map();

  add(connection) {
    const id = randomId();
    this.#pairs.set(id, connection);
    setTimeout(() => this.#pairs.delete(id), 10 * 60 * 1000).unref();
    return id;
  }

  get(id) {
    const pair = this.#pairs.get(id);
    if (!pair) invalid("配对已过期，请重新连接 OpenCode。");
    return pair;
  }

  remove(id) { this.#pairs.delete(id); }
}

export async function agentRequest(repository, request, read, pairs, library = null) {
  const tasks = repository.agentTasks;
  const baseUrl = `http://${request.headers.host}`;
  const path = request.url.split("?")[0];
  const match = path.match(/^\/api\/v1\/agent\/tasks\/([A-Za-z0-9]{12})(?:\/(attachments)\/([a-f0-9]{64})|\/(artifacts))?$/);
  const guideMatch = path.match(/^\/api\/v1\/agent\/guides\/([A-Za-z0-9._-]+)$/);
  const handoffMatch = path.match(/^\/api\/v1\/opencode\/handoff\/([A-Za-z0-9_-]{1,64})$/);
  const engineDeleteMatch = path.match(/^\/api\/v1\/opencode\/engines\/([A-Za-z0-9_-]{1,64})$/);
  if (request.method === "GET") {
    if (path === "/api/v1/agent/guides") return agentGuideCatalog.list(baseUrl);
    if (path === "/api/v1/agent/review-prompt") {
      const searchParams = new URL(request.url, baseUrl).searchParams;
      return {
        guidesUrl: `${baseUrl}/api/v1/agent/guides`,
        prompt: AgentTaskPrompt.forVisualReview({
          guidesBaseUrl: baseUrl,
          targetUrl: searchParams.get("url") ?? "",
          projectContext: searchParams.get("context") ?? "",
          focus: searchParams.get("focus") ?? "",
        }),
      };
    }
    if (guideMatch) {
      const guide = await agentGuideCatalog.get(guideMatch[1], baseUrl);
      if (!guide) throw new SubmissionError(404, "GUIDE_NOT_FOUND", "找不到指定的 Agent 指南");
      return guide;
    }
    if (handoffMatch) return repository.request(false, () => tasks.handoff(handoffMatch[1], baseUrl));
    if (match && !match[4]) return repository.request(false, () => match[3] ? tasks.attachment(match[1], match[3]) : tasks.read(match[1], baseUrl));
    if (path === "/api/v1/opencode/config") return repository.request(false, () => publicConfig(tasks.config()));
    if (path === "/api/v1/opencode/stats") return repository.request(false, () => tasks.stats());
    if (path === "/api/v1/opencode/bindings") return repository.request(false, () => tasks.config().bindings);
    if (path === "/api/v1/opencode/overview") {
      return repository.request(false, () => {
        const config = publicConfig(tasks.config());
        return {
          config,
          stats: tasks.stats(),
          bindings: config.bindings,
          discoveredApps: tasks.discoveredApps(),
          serverUrl: baseUrl,
          guidesUrl: `${baseUrl}/api/v1/agent/guides`,
        };
      });
    }
  }
  if (request.method === "POST" && path === "/api/v1/agent/submissions") {
    if (!library) throw new SubmissionError(500, "INTERNAL_ERROR", "素材库未初始化");
    const { body } = await read(request);
    const intake = Submission.fromAgentReview(body);
    const published = await library.publish((address) => intake.buildResource(address.rootId));
    const delivery = await library.submit(published.address, published.stamp, { images: true, react: true });
    return {
      rootId: published.address.rootId,
      stamp: published.stamp,
      submissionId: delivery.id,
      controlCenterUrl: `${baseUrl}/library/#${published.address.rootId}`,
      task: delivery.task ?? null,
    };
  }
  if (request.method === "POST" && match && !match[3]) {
    const { body, bytes } = await read(request);
    if (match[4] === "artifacts") return repository.request(true, () => tasks.uploadArtifact(match[1], body, bytes));
    return repository.request(true, () => tasks.update(match[1], body, bytes));
  }
  if (request.method === "POST" && path === "/api/v1/opencode/pair") {
    const { body } = await read(request);
    const link = pairUrl(body?.local === true ? await localPairLink(request) : body?.link, request);
    const connection = { url: link.origin, token: await OpenCodeClient.pair(link) };
    const result = await discover(connection);
    return { ...result, pairId: pairs.add(connection) };
  }
  if (request.method === "POST" && path === "/api/v1/opencode/engines") {
    const { body } = await read(request);
    const current = await repository.request(false, () => tasks.config());
    const connection = body?.pairId ? pairs.get(body.pairId) : null;
    if (!connection) invalid("请先通过配对获取有效的 pairId");
    const { engines, engine } = upsertEngine(current.engines, connection, { id: body?.id, name: body?.name });
    const annotationUrl = current.annotationUrl || defaultAnnotationUrl(request, engine.url);
    const next = { ...current, url: engines[0].url, token: engines[0].token, annotationUrl, engines };
    await repository.request(true, () => repository.transact("readwrite", (records) => records.setting("opencode-config", next)));
    pairs.remove(body.pairId);
    return publicConfig(next);
  }
  if (request.method === "DELETE" && engineDeleteMatch) {
    const current = await repository.request(false, () => tasks.config());
    const targetId = engineDeleteMatch[1];
    const engines = (current.engines ?? []).filter((item) => item.id !== targetId);
    if (engines.length === (current.engines ?? []).length) invalid("找不到指定的 OpenCode 引擎");
    const bindings = (current.bindings ?? []).filter((item) => (item.engineId || "default") !== targetId);
    const primary = engines[0] ?? null;
    const next = {
      ...current,
      enabled: engines.length ? current.enabled : false,
      url: primary?.url ?? "",
      token: primary?.token ?? "",
      engines,
      bindings,
    };
    await repository.request(true, () => repository.transact("readwrite", (records) => records.setting("opencode-config", next)));
    return publicConfig(next);
  }
  if (request.method === "PUT" && path === "/api/v1/opencode/config") {
    const { body } = await read(request);
    const current = await repository.request(false, () => tasks.config());
    let engines = current.engines ?? [];
    let connection = { url: current.url, token: current.token };
    if (body?.pairId) {
      const paired = pairs.get(body.pairId);
      const updated = upsertEngine(engines, paired, { id: body?.engineId, name: body?.engineName });
      engines = updated.engines;
      connection = { url: engines[0].url, token: engines[0].token };
    } else if (body?.paired && engines.length) {
      connection = { url: engines[0].url, token: engines[0].token };
    } else if (body?.url) {
      connection = { url: endpoint(body.url, "OpenCode"), token: current.token };
    }
    const config = await configuration(body, request, { ...current, ...connection, engines });
    await repository.request(true, () => repository.transact("readwrite", (records) => records.setting("opencode-config", config)));
    if (body?.pairId) pairs.remove(body.pairId);
    return publicConfig(config);
  }
  if (request.method === "PUT" && path === "/api/v1/opencode/bindings") {
    const { body } = await read(request);
    const current = await repository.request(false, () => tasks.config());
    let engines = current.engines ?? [];
    if (body?.pairId) {
      const paired = pairs.get(body.pairId);
      engines = upsertEngine(engines, paired, { id: body?.engineId, name: body?.engineName }).engines;
    }
    const primary = engines[0] ?? null;
    const config = { ...current, url: primary?.url ?? current.url, token: primary?.token ?? current.token, engines };
    if (!config.engines.length) invalid("请先连接 OpenCode");
    if (!config.annotationUrl) config.annotationUrl = defaultAnnotationUrl(request, config.engines[0].url);
    if (config.enabled) {
      for (const eng of config.engines) checkListener(config.annotationUrl, request.socket.server.address(), eng.url);
    }
    const checked = await validateBindings(config, body?.bindings);
    await repository.request(true, () => repository.transact("readwrite", (records) =>
      records.setting("opencode-config", { ...config, bindings: checked })));
    if (body?.pairId) pairs.remove(body.pairId);
    return checked;
  }
  if (request.method === "POST" && ["/api/v1/opencode/test", "/api/v1/opencode/agents"].includes(path)) {
    const { body } = await read(request);
    const current = body?.paired ? await repository.request(false, () => tasks.config()) : null;
    const connection = body?.pairId
      ? pairs.get(body.pairId)
      : body?.paired
        ? resolveEngine(current, body?.engineId)
        : { url: endpoint(body?.url, "OpenCode") };
    if (!connection?.url) invalid("请先连接 OpenCode");
    const client = clientFor(connection);
    if (path.endsWith("/agents")) return client.agents(await client.project(body.projectId ?? body.openCodeProjectId));
    if (body.paired) return discover(connection, body.projectId);
    const [info, projects] = await Promise.all([client.getInfo(), client.projects()]);
    return { version: info.version, projects: projects.map(({ id, name }) => ({ id, name })) };
  }
  throw new SubmissionError(404, "NOT_FOUND", "接口不存在");
}

async function ensureHost(client, job, project) {
  const { sessionID, config } = job;
  let session;
  if (!job.newHost) {
    try { session = await client.session(sessionID); }
    catch (error) { if (error.upstreamStatus !== 404) throw error; }
  }
  session ??= await client.createSession({
    directory: project.canonical,
    agentID: config.agentId,
    id: sessionID,
    title: `Annotation All · ${project.name}`,
  });
  if (session.location.directory !== job.config.workingDirectory ||
      session.agent !== config.agentId || session.parentID || session.time?.archived) {
    invalid("主控会话与项目或 Agent 不匹配，请检查 OpenCode 会话");
  }
}

export function startDispatch(server, repository, ready) {
  const tasks = repository.agentTasks;
  let stopped = false;
  let timer;
  async function dispatch() {
    const job = await repository.request(true, () => tasks.prepare());
    if (!job || stopped) return;
    const current = () => !stopped && repository.request(false, () => tasks.current(job));
    try {
      checkListener(job.config.annotationUrl, server.address(), job.config.url);
      const client = clientFor(job.config);
      const project = job.project;
      if (!await current()) return;
      await ensureHost(client, job, project);
      if (!job.retry || !await client.received(job)) {
        if (!await current()) return;
        await client.prompt({ sessionID: job.sessionID, messageID: job.messageID, text: job.prompt });
      }
      if (!stopped) await repository.request(true, () => tasks.dispatched(job));
    } catch (error) {
      if (!stopped) await repository.request(true, () => tasks.failed(job, error.message));
    }
  }
  async function tick() {
    try { await dispatch(); }
    catch (error) { if (!stopped) console.error("OpenCode 任务队列：", error.message); }
    if (!stopped) timer = setTimeout(tick, 1000).unref();
  }
  server.once("listening", () => ready.then(() => { if (!stopped) void tick(); }, () => {}));
  server.once("close", () => { stopped = true; clearTimeout(timer); });
}
