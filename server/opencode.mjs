import { posix, win32 } from "node:path";

export class OpenCodeError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function requireInput(valid, field) {
  if (!valid) throw new OpenCodeError(400, "OPENCODE_INVALID_INPUT", `Invalid OpenCode ${field}.`);
}

function requireResponse(valid, resource) {
  if (!valid) throw new OpenCodeError(502, "OPENCODE_INVALID_RESPONSE", `Invalid OpenCode ${resource} response.`);
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isDirectory(value) {
  return hasText(value) && !value.includes("\0") && (posix.isAbsolute(value) || win32.isAbsolute(value));
}

function isSessionID(value) {
  return typeof value === "string" && /^ses_[A-Za-z0-9]{12}$/.test(value);
}

function isMessageID(value) {
  return typeof value === "string" && /^msg_[A-Za-z0-9]{12}$/.test(value);
}

function sessionPath(id) {
  requireInput(isSessionID(id), "session ID");
  return `session/${id}`;
}

function readSession(response, id) {
  const session = response?.data;
  requireResponse(isObject(session) && session.id === id && hasText(session.projectID) &&
    isDirectory(session.location?.directory), "session");
  return session;
}

export class OpenCodeClient {
  #baseUrl;
  #fetch;
  #timeoutMs;
  #token;

  constructor({ baseUrl, token, fetchImpl = fetch, timeoutMs = 10_000 } = {}) {
    const url = hasText(baseUrl) && URL.parse(baseUrl);
    requireInput(url && /^https?:\/\/[^/]/i.test(baseUrl) && !/[\\?#\s]/.test(baseUrl) &&
      !url.username && !url.password, "base URL (expected HTTP or HTTPS without credentials, query or fragment)");
    requireInput(typeof fetchImpl === "function", "fetch implementation");
    requireInput(Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 2_147_483_647, "timeout");
    this.#baseUrl = `${url.href.replace(/\/+$/, "")}/api/`;
    this.#fetch = fetchImpl;
    this.#timeoutMs = timeoutMs;
    this.#token = token;
  }

  static async pair(link) {
    // The JSON exchange is the official app flow. Never follow the browser redirect.
    let result;
    try {
      const response = await fetch(link, { headers: { Accept: "application/json" }, redirect: "error",
        signal: AbortSignal.timeout(10000) });
      if (response.ok) result = await response.json();
      else await response.body?.cancel();
    } catch {
      throw new OpenCodeError(502, "OPENCODE_UNAVAILABLE", "无法连接 OpenCode，请确认服务正在运行，再用新链接配对。");
    }
    if (!hasText(result?.token)) throw new OpenCodeError(400, "PAIR_FAILED", "配对链接无效或已过期，请重新生成链接。");
    return result.token;
  }

  async #request(path, { query, body } = {}) {
    const url = new URL(path, this.#baseUrl);
    if (query) url.search = new URLSearchParams(query);
    const signal = AbortSignal.timeout(this.#timeoutMs);
    const headers = { Accept: "application/json" };
    if (this.#token) headers.Authorization = `Basic ${Buffer.from(`opencode:${this.#token}`).toString("base64")}`;
    if (body) headers["Content-Type"] = "application/json";
    try {
      const response = await this.#fetch(url.href, {
        method: body ? "POST" : "GET",
        headers, body: JSON.stringify(body), signal, redirect: "error", credentials: "omit"
      });
      if (!response.ok) {
        await response.body?.cancel();
        const message = response.status === 401 ? "OpenCode 连接已失效，请使用新链接重新配对。" : `OpenCode ${path} 返回 HTTP ${response.status}`;
        const error = new OpenCodeError(502, "OPENCODE_HTTP_ERROR", message);
        error.upstreamStatus = response.status;
        throw error;
      }
      return await response.json();
    } catch (error) {
      if (error instanceof OpenCodeError) throw error;
      if (signal.aborted) throw new OpenCodeError(504, "OPENCODE_TIMEOUT", `OpenCode ${path} timed out.`);
      if (error instanceof SyntaxError) throw new OpenCodeError(502, "OPENCODE_INVALID_RESPONSE", `OpenCode ${path} returned invalid JSON.`);
      throw new OpenCodeError(502, "OPENCODE_UNAVAILABLE", `OpenCode ${path} request failed.`);
    }
  }

  async getInfo() {
    const response = await this.#request("info");
    const info = isObject(response) && "data" in response ? response.data : response;
    requireResponse(hasText(info?.version), "info");
    return { version: info.version };
  }

  async probe() {
    const [info, projects] = await Promise.all([this.getInfo(), this.projects()]);
    const major = Number.parseInt(String(info.version).split(".")[0], 10);
    const supported = Number.isInteger(major) ? major >= 2 : true;
    if (!supported) {
      throw new OpenCodeError(502, "OPENCODE_UNSUPPORTED_VERSION", `OpenCode 版本 ${info.version} 不受支持，请升级至 OpenCode 2.x。`);
    }
    return {
      version: info.version,
      protocol: "opencode-v2",
      capabilities: {
        projects: true,
        agents: true,
        sessions: true,
        prompts: true,
      },
      projects,
    };
  }

  async #rawProjects() {
    const projects = await this.#request("project");
    requireResponse(Array.isArray(projects), "project list");
    const ids = new Set();
    return projects.map(project => {
      requireResponse(hasText(project?.id) && !ids.has(project.id) && isDirectory(project.canonical) &&
        (project.name === undefined || typeof project.name === "string"), "project");
      ids.add(project.id);
      const name = project.name?.trim() || win32.basename(project.canonical) || project.id;
      const active = Number(project.time?.active ?? project.time?.updated ?? project.time?.created ?? 0);
      return { id: project.id, name, canonical: project.canonical, hasVcs: Boolean(project.vcs), active };
    });
  }

  // canonical belongs to the OpenCode host. Only id and name go to settings clients.
  async projects() {
    const byCanonical = new Map();
    for (const item of await this.#rawProjects()) {
      const prev = byCanonical.get(item.canonical);
      if (!prev || (item.hasVcs && !prev.hasVcs) || (item.hasVcs === prev.hasVcs && item.active > prev.active)) {
        byCanonical.set(item.canonical, item);
      }
    }
    return [...byCanonical.values()].map(({ id, name, canonical }) => ({ id, name, canonical }));
  }

  async project(projectID) {
    requireInput(hasText(projectID) && !isDirectory(projectID), "project ID");
    const project = (await this.#rawProjects()).find(item => item.id === projectID);
    if (!project) throw new OpenCodeError(400, "OPENCODE_PROJECT_NOT_FOUND", "OpenCode project not found.");
    return { id: project.id, name: project.name, canonical: project.canonical };
  }

  async agents(project) {
    const query = { "location[directory]": project.canonical };
    const response = await this.#request("agent", { query });
    requireResponse(response?.location === undefined || response.location?.directory === project.canonical, "agent location");
    const agents = response?.data;
    requireResponse(Array.isArray(agents) && agents.every(agent => hasText(agent?.id) && hasText(agent.name) &&
      ["primary", "all", "subagent"].includes(agent.mode) && typeof agent.hidden === "boolean"), "agent list");
    return agents.filter(agent => !agent.hidden && agent.mode !== "subagent").map(({ id, name }) => ({ id, name }));
  }

  async createSession({ directory, agentID, id, title } = {}) {
    requireInput(isDirectory(directory), "canonical project directory");
    requireInput(hasText(agentID), "agent ID");
    requireInput(isSessionID(id), "session ID");
    requireInput(hasText(title), "session title");
    const body = { id, agent: agentID, title, location: { directory } };
    const session = readSession(await this.#request("session", { body }), id);
    requireResponse(session.location.directory === directory && session.agent === agentID, "session creation");
    return session;
  }

  async prompt({ sessionID, messageID, text } = {}) {
    requireInput(isMessageID(messageID), "message ID");
    requireInput(hasText(text), "prompt text");
    const body = { id: messageID, text };
    const item = (await this.#request(`${sessionPath(sessionID)}/prompt`, { body }))?.data;
    requireResponse(item?.id === messageID && item.sessionID === sessionID && item.type === "user" &&
      item.payload?.text === text, "prompt acknowledgement");
    return item;
  }

  async session(sessionID) {
    return readSession(await this.#request(sessionPath(sessionID)), sessionID);
  }

  async received({ sessionID, messageID, prompt }) {
    const path = sessionPath(sessionID);
    // Delivery moves a message from the inbox to history, so check in that order.
    const inbox = (await this.#request(`${path}/inbox`))?.data;
    requireResponse(Array.isArray(inbox), "inbox");
    const queued = inbox.find(item => item?.id === messageID);
    if (queued) {
      requireResponse(queued.sessionID === sessionID && queued.type === "user" && queued.payload?.text === prompt, "queued prompt");
      return true;
    }
    try {
      const message = (await this.#request(`${path}/message/${messageID}`))?.data;
      requireResponse(message?.id === messageID && message.type === "user" && message.text === prompt, "delivered prompt");
      return true;
    } catch (error) {
      if (error.upstreamStatus === 404) return false;
      throw error;
    }
  }
}
