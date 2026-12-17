import { isIPv4 } from "node:net";
import { execFile } from "node:child_process";
import { posix, win32 } from "node:path";
import { promisify } from "node:util";
import { networkInterfaces } from "node:os";
import { randomId } from "../extension/domain/random-id.js";
import { ApplicationIdentity } from "../extension/domain/application-identity.js";
import { SubmissionError } from "./submission.mjs";
import { OpenCodeClient } from "./opencode.mjs";

export function invalidConfig(message) {
  throw new SubmissionError(400, "BAD_CONFIGURATION", message);
}

export function lanAddress(ip) {
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
}

export function isLocalHost(host) {
  return host === "127.0.0.1" || lanAddress(host);
}

export function localAddresses() {
  return Object.values(networkInterfaces()).flat().map((item) => item.address);
}

export function isLocalRequest(request) {
  const remote = request.socket.remoteAddress.replace(/^::ffff:/, "");
  return remote === "127.0.0.1" || remote === "::1" || localAddresses().includes(remote);
}

export function endpoint(value, label, { allowLoopback = true } = {}) {
  const url = typeof value === "string" && URL.parse(value.trim());
  const validHost = url && (allowLoopback ? isLocalHost(url.hostname) : lanAddress(url.hostname));
  if (!url || !["http:", "https:"].includes(url.protocol) || !validHost ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    invalidConfig(`${label} 请填写有效的本机或局域网地址和端口，例如 http://192.168.10.4:4400`);
  }
  return url.origin;
}

export function normalizeEngines(saved) {
  if (!Array.isArray(saved?.engines)) return [];
  return saved.engines
    .filter((item) => item && typeof item.id === "string" && item.id && typeof item.url === "string" && item.url)
    .map((item) => ({
      id: item.id,
      name: (typeof item.name === "string" && item.name.trim()) || URL.parse(item.url)?.host || item.id,
      url: item.url,
      token: item.token ?? "",
    }));
}

export function normalizeConfig(saved) {
  return {
    enabled: Boolean(saved?.enabled),
    annotationUrl: saved?.annotationUrl ?? "",
    engines: normalizeEngines(saved),
    bindings: Array.isArray(saved?.bindings) ? saved.bindings : [],
  };
}

export function publicConfig({ enabled, annotationUrl, bindings = [], engines = [] }) {
  const publicEngines = engines.map(({ id, name, url, token }) => ({
    id,
    name,
    url,
    paired: Boolean(token),
  }));
  return {
    enabled: Boolean(enabled),
    annotationUrl: annotationUrl ?? "",
    bindings,
    engines: publicEngines,
    ...(publicEngines.some((item) => item.paired) && { paired: true }),
  };
}

export function findEngine(config, engineId) {
  const engines = config.engines ?? [];
  if (engineId) return engines.find((item) => item.id === engineId) ?? null;
  return engines[0] ?? null;
}

export function resolveEngine(config, engineId) {
  const engines = config.engines ?? [];
  if (engineId) {
    const found = engines.find((item) => item.id === engineId);
    if (!found) invalidConfig("找不到指定的 OpenCode 引擎");
    return found;
  }
  return engines[0] ?? null;
}

export function upsertEngine(engines, connection, { id, name } = {}) {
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

export function clientFor({ url, token }) {
  return new OpenCodeClient({ baseUrl: url, token });
}

export async function localPairLink(request) {
  const remote = request.socket.remoteAddress.replace(/^::ffff:/, "");
  if (!isLocalRequest(request) && !lanAddress(remote)) {
    invalidConfig("仅允许从本机或可信局域网触发服务端 OpenCode 配对，或改用配对链接。");
  }
  const run = promisify(execFile);
  const bin = process.env.OPENCODE_BIN || (process.platform === "win32" ? "opencode.exe" : "opencode");
  try {
    const { stdout } = await run(bin, ["pair"], { timeout: 10000 });
    const matched = stdout.match(/https?:\/\/[^\s]+\/auth\/connect\/[\w-]+/)?.[0];
    if (!matched) invalidConfig("服务端主机 opencode pair 未返回有效配对链接。");
    return matched;
  } catch (error) {
    if (error instanceof SubmissionError) throw error;
    invalidConfig("服务端主机未找到 OpenCode。请确认 opencode 已在 PATH 中且正在运行，或改用配对链接。");
  }
}

export function pairUrl(input, request) {
  const link = typeof input === "string" && URL.parse(input.trim());
  if (!link || !["http:", "https:"].includes(link.protocol) || link.username || link.password || link.search || link.hash ||
      !/^\/auth\/connect\/[\w-]{1,512}$/.test(link.pathname) ||
      !(lanAddress(link.hostname) || (link.hostname === "127.0.0.1" && isLocalRequest(request)))) {
    invalidConfig("请粘贴 opencode pair 生成的完整本机或局域网链接。");
  }
  return link;
}

export function defaultAnnotationUrl(request, openCodeUrl) {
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
  invalidConfig("OpenCode 位于其他设备，请用局域网地址打开控制中心，并以 HOST=0.0.0.0 启动服务。");
}

export function checkListener(annotationUrl, listener, openCodeUrl) {
  const local = new URL(annotationUrl);
  const isLoopback = local.hostname === "127.0.0.1";
  const openCodeHost = openCodeUrl ? URL.parse(openCodeUrl)?.hostname : null;
  const remoteOpenCode = openCodeHost && openCodeHost !== "127.0.0.1" && !localAddresses().includes(openCodeHost);
  if (remoteOpenCode && isLoopback) {
    invalidConfig("OpenCode 位于其他设备，Annotation All 回调地址需指向本机局域网 IP（请以 HOST=0.0.0.0 启动服务）");
  }
  const boundToAddress = ["0.0.0.0", "::", local.hostname].includes(listener.address);
  const validInterface = isLoopback || localAddresses().includes(local.hostname);
  if (local.protocol !== "http:" || Number(local.port || 80) !== listener.port || !boundToAddress || !validInterface) {
    invalidConfig("Annotation All 地址需指向此服务的监听 IP 和端口。局域网访问请使用 HOST=0.0.0.0 启动服务");
  }
}

export async function discover(connection, projectId) {
  const client = clientFor(connection);
  const { version, protocol, capabilities, projects } = await client.probe();
  const current = projects.find((item) => item.id === projectId) ?? projects.find((item) => item.canonical === process.cwd());
  const selected = current ?? (projects.length === 1 ? projects[0] : null);
  const agents = selected ? await client.agents(selected) : [];
  return {
    version,
    protocol,
    capabilities,
    projects: projects.map(({ id, name }) => ({ id, name })),
    projectId: selected?.id ?? "",
    agents,
  };
}

async function destination(client, binding) {
  const project = await client.project(binding.openCodeProjectId);
  const paths = project.canonical.startsWith("/") ? posix : win32;
  const directory = binding.workingDirectory || project.canonical;
  if (typeof directory !== "string" || !paths.isAbsolute(directory) || /[\x00-\x1f]/.test(directory)) {
    invalidConfig("工作目录必须是绝对路径");
  }
  const normalized = paths.normalize(directory);
  const relative = paths.relative(project.canonical, normalized);
  if (relative === ".." || relative.startsWith(`..${paths.sep}`) || paths.isAbsolute(relative)) {
    invalidConfig("工作目录必须位于所选 OpenCode 项目目录内");
  }
  const target = { ...project, canonical: normalized };
  const agents = await client.agents(target);
  const agent = agents.find((item) => item.id === binding.agentId);
  if (!agent) invalidConfig("请选择该项目可用的主控 Agent");
  return { projectName: project.name, workingDirectory: normalized, agentName: agent.name };
}

export async function validateBindings(config, list) {
  if (!Array.isArray(list) || list.length > 100) invalidConfig("请提供有效的项目绑定列表");
  const checked = [];
  const keys = new Set();
  for (const binding of list) {
    if (!binding || typeof binding.openCodeProjectId !== "string" || typeof binding.agentId !== "string" ||
        typeof binding.workingDirectory !== "string") {
      invalidConfig("项目绑定字段无效");
    }
    let identity;
    try { identity = new ApplicationIdentity({ ...binding, schemaVersion: 1 }); }
    catch (error) { invalidConfig(error.message); }
    if (keys.has(identity.key)) invalidConfig("同一 appId 和子项目只能绑定一次");
    keys.add(identity.key);
    const engine = resolveEngine(config, binding.engineId);
    if (!engine?.url || !engine?.token) invalidConfig("请先连接并配对 OpenCode 引擎");
    let resolved;
    try {
      resolved = await destination(clientFor(engine), binding);
    } catch (error) {
      const label = `${identity.displayName} (${identity.appId}${identity.projectId ? `/${identity.projectId}` : ""})`;
      if (error instanceof SubmissionError) invalidConfig(`应用「${label}」绑定无效：${error.message}`);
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

export async function buildConfiguration(body, request, current) {
  if (typeof body?.enabled !== "boolean") invalidConfig("请明确是否启用 OpenCode");
  const bindings = Array.isArray(body.bindings) ? body.bindings : current.bindings ?? [];
  const engines = Array.isArray(current.engines) ? current.engines : [];
  const primary = engines[0] ?? null;
  const annotationUrl = body.annotationUrl
    ? endpoint(body.annotationUrl, "Annotation All")
    : body.enabled ? defaultAnnotationUrl(request, primary?.url) : (current.annotationUrl ?? "");
  const config = {
    enabled: body.enabled,
    annotationUrl,
    engines,
    bindings,
  };
  if (!config.enabled) return config;
  if (!config.engines.length) invalidConfig("请先连接并配对 OpenCode");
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
    if (!pair) invalidConfig("配对已过期，请重新连接 OpenCode。");
    return pair;
  }

  remove(id) { this.#pairs.delete(id); }
}
