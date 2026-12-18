import { Submission, SubmissionError } from "./submission.mjs";
import { OpenCodeClient } from "./opencode.mjs";
import { agentGuideCatalog } from "./agent-guide.mjs";
import { AgentTaskPrompt } from "./agent-prompt.mjs";
import {
  buildConfiguration,
  checkListener,
  clientFor,
  defaultAnnotationUrl,
  discover,
  endpoint,
  invalidConfig,
  lanAddress,
  localPairLink,
  pairUrl,
  PendingPairs,
  publicConfig,
  resolveEngine,
  upsertEngine,
  validateBindings,
} from "./opencode-registry.mjs";
import { startDispatch } from "./task-dispatcher.mjs";

export { lanAddress, PendingPairs, startDispatch };

export async function agentRequest(repository, request, read, pairs, library = null, onWake = null, onEvent = null) {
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
    onWake?.();
    onEvent?.("library.changed", { rootId: published.address.rootId });
    onEvent?.("task.changed", { submissionId: delivery.id, status: delivery.task?.status ?? "unbound" });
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
    if (match[4] === "artifacts") {
      const result = await repository.request(true, () => tasks.uploadArtifact(match[1], body, bytes));
      onEvent?.("task.changed", { action: "artifact", feedbackId: body?.feedbackId ?? null });
      return result;
    }
    const result = await repository.request(true, () => tasks.update(match[1], body, bytes));
    onEvent?.("task.changed", { action: body?.action ?? "update", status: result?.status ?? null });
    return result;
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
    if (!connection) invalidConfig("请先通过配对获取有效的 pairId");
    const { engines, engine } = upsertEngine(current.engines, connection, { id: body?.id, name: body?.name });
    const annotationUrl = current.annotationUrl || defaultAnnotationUrl(request, engine.url);
    const next = { ...current, annotationUrl, engines };
    await repository.request(true, () => repository.transact("readwrite", (records) => records.setting("opencode-config", next)));
    pairs.remove(body.pairId);
    onWake?.();
    onEvent?.("task.changed", { action: "engine.upsert" });
    return publicConfig(next);
  }
  if (request.method === "DELETE" && engineDeleteMatch) {
    const current = await repository.request(false, () => tasks.config());
    const targetId = engineDeleteMatch[1];
    const engines = (current.engines ?? []).filter((item) => item.id !== targetId);
    if (engines.length === (current.engines ?? []).length) invalidConfig("找不到指定的 OpenCode 引擎");
    const bindings = (current.bindings ?? []).filter((item) => (item.engineId || "default") !== targetId);
    const next = {
      ...current,
      enabled: engines.length ? current.enabled : false,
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
    if (body?.pairId) {
      const paired = pairs.get(body.pairId);
      engines = upsertEngine(engines, paired, { id: body?.engineId, name: body?.engineName }).engines;
    } else if (body?.url && !body?.paired) {
      const validatedUrl = endpoint(body.url, "OpenCode");
      if (engines.length) {
        engines = [{ ...engines[0], url: validatedUrl }, ...engines.slice(1)];
      }
    }
    const config = await buildConfiguration(body, request, { ...current, engines });
    await repository.request(true, () => repository.transact("readwrite", (records) => records.setting("opencode-config", config)));
    if (body?.pairId) pairs.remove(body.pairId);
    if (config.enabled) onWake?.();
    onEvent?.("task.changed", { action: "config.update" });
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
    const config = { ...current, engines };
    if (!config.engines.length) invalidConfig("请先连接 OpenCode");
    if (!config.annotationUrl) config.annotationUrl = defaultAnnotationUrl(request, config.engines[0].url);
    if (config.enabled) {
      for (const eng of config.engines) checkListener(config.annotationUrl, request.socket.server.address(), eng.url);
    }
    const checked = await validateBindings(config, body?.bindings);
    await repository.request(true, () => repository.transact("readwrite", (records) =>
      records.setting("opencode-config", { ...config, bindings: checked })));
    if (body?.pairId) pairs.remove(body.pairId);
    if (config.enabled) onWake?.();
    onEvent?.("task.changed", { action: "bindings.update" });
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
    if (!connection?.url) invalidConfig("请先连接 OpenCode");
    const client = clientFor(connection);
    if (path.endsWith("/agents")) return client.agents(await client.project(body.projectId ?? body.openCodeProjectId));
    if (body.paired) return discover(connection, body.projectId);
    const [info, projects] = await Promise.all([client.getInfo(), client.projects()]);
    return { version: info.version, projects: projects.map(({ id, name }) => ({ id, name })) };
  }
  throw new SubmissionError(404, "NOT_FOUND", "接口不存在");
}
