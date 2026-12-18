import { checkListener, clientFor, invalidConfig } from "./opencode-registry.mjs";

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
    invalidConfig("主控会话与项目或 Agent 不匹配，请检查 OpenCode 会话");
  }
}

export class TaskDispatcher {
  #server;
  #repository;
  #ready;
  #onEvent;
  #stopped = false;
  #running = false;
  #pendingWake = false;
  #timer = null;

  constructor(server, repository, ready, onEvent = null) {
    this.#server = server;
    this.#repository = repository;
    this.#ready = ready;
    this.#onEvent = onEvent;
  }

  start() {
    this.#server.once("listening", () => this.#ready.then(() => { if (!this.#stopped) this.wake(); }, () => {}));
    this.#server.once("close", () => this.stop());
    return this;
  }

  stop() {
    this.#stopped = true;
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
  }

  wake() {
    if (this.#stopped) return;
    if (this.#running) {
      this.#pendingWake = true;
      return;
    }
    if (this.#timer) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    this.#timer = setTimeout(() => void this.#tick(), 20).unref();
  }

  async #dispatchOnce() {
    const tasks = this.#repository.agentTasks;
    const job = await this.#repository.request(true, () => tasks.prepare());
    if (!job || this.#stopped) return false;
    const current = () => !this.#stopped && this.#repository.request(false, () => tasks.current(job));
    try {
      checkListener(job.config.annotationUrl, this.#server.address(), job.config.url);
      const client = clientFor(job.config);
      if (!await current()) return true;
      await ensureHost(client, job, job.project);
      if (!job.retry || !await client.received(job)) {
        if (!await current()) return true;
        await client.prompt({ sessionID: job.sessionID, messageID: job.messageID, text: job.prompt });
      }
      if (!this.#stopped) {
        await this.#repository.request(true, () => tasks.dispatched(job));
        this.#onEvent?.({ action: "dispatched", submissionId: job.id });
      }
    } catch (error) {
      if (!this.#stopped) {
        await this.#repository.request(true, () => tasks.failed(job, error.message));
        this.#onEvent?.({ action: "failed", submissionId: job.id });
      }
    }
    return true;
  }

  async #tick() {
    this.#running = true;
    let processed = false;
    try {
      processed = await this.#dispatchOnce();
    } catch (error) {
      if (!this.#stopped) console.error("OpenCode 任务队列：", error.message);
    } finally {
      this.#running = false;
    }
    if (this.#stopped) return;
    if (processed || this.#pendingWake) {
      this.#pendingWake = false;
      this.#timer = setTimeout(() => void this.#tick(), 150).unref();
    } else {
      this.#timer = setTimeout(() => void this.#tick(), 1000).unref();
    }
  }
}

export function startDispatch(server, repository, ready, onEvent = null) {
  return new TaskDispatcher(server, repository, ready, onEvent).start();
}
