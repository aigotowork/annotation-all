import { createHash } from "node:crypto";
import { randomId } from "../extension/domain/random-id.js";
import { SubmissionError } from "./submission.mjs";
import { AgentTaskPrompt } from "./agent-prompt.mjs";
import { findEngine, normalizeConfig } from "./opencode-registry.mjs";

const now = () => new Date().toISOString();
const text = (value, limit) => typeof value === "string" && value.trim() && value.length <= limit;
const hostScopeKey = (url, route) => JSON.stringify([url, route.openCodeProjectId, route.workingDirectory, route.agentId]);

function conflict() {
  throw new SubmissionError(409, "TASK_STATE_CONFLICT", "任务状态或轮次已变化，请刷新后再试");
}

function matchBinding(bindings, identity) {
  if (!identity?.appId) return null;
  return (bindings ?? []).find((item) =>
    item.appId === identity.appId && (item.projectId ?? "") === (identity.projectId ?? "")) ?? null;
}

function routeFromBinding(binding, identity, engine) {
  return {
    engineId: binding.engineId || engine?.id || "default",
    engineName: engine?.name || binding.engineName || "",
    openCodeProjectId: binding.openCodeProjectId,
    projectName: binding.projectName,
    workingDirectory: binding.workingDirectory,
    agentId: binding.agentId,
    agentName: binding.agentName,
    application: {
      appId: identity.appId,
      projectId: identity.projectId ?? "",
      displayName: identity.displayName,
    },
  };
}

function parseRoute(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      engineId: parsed.engineId ?? "",
      engineName: parsed.engineName ?? "",
      openCodeProjectId: parsed.openCodeProjectId ?? "",
      projectName: parsed.projectName ?? "",
      workingDirectory: parsed.workingDirectory ?? "",
      agentId: parsed.agentId ?? "",
      agentName: parsed.agentName ?? "",
      application: parsed.application ?? null,
    };
  } catch {
    return null;
  }
}

function hasRouteTarget(route) {
  return Boolean(route?.openCodeProjectId && route?.workingDirectory && route?.agentId);
}

function isDestinationChanged(config, route) {
  if (!hasRouteTarget(route)) return false;
  return !(config.bindings ?? []).some((binding) =>
    binding.appId === route.application?.appId &&
    (binding.projectId ?? "") === (route.application?.projectId ?? "") &&
    (!route.engineId || !binding.engineId || binding.engineId === route.engineId) &&
    binding.openCodeProjectId === route.openCodeProjectId &&
    binding.workingDirectory === route.workingDirectory &&
    binding.agentId === route.agentId);
}

export class AgentTasks {
  #db;
  #repository;

  constructor(db, repository) {
    this.#db = db;
    this.#repository = repository;
    db.exec(`CREATE TABLE IF NOT EXISTS agent_hosts (
      scope TEXT PRIMARY KEY NOT NULL, session_id TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agent_tasks (
      submission_id TEXT PRIMARY KEY NOT NULL REFERENCES submissions(id),
      scope TEXT NOT NULL, token TEXT UNIQUE NOT NULL, status TEXT NOT NULL,
      progress TEXT NOT NULL, summary TEXT, note TEXT, round INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL, prompt TEXT, message_id TEXT, attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT
    );
    CREATE INDEX IF NOT EXISTS agent_tasks_status ON agent_tasks(scope, status, updated_at);
    CREATE TABLE IF NOT EXISTS agent_requests (
      token TEXT NOT NULL, request_id TEXT NOT NULL, hash TEXT NOT NULL, result TEXT NOT NULL,
      PRIMARY KEY (token, request_id)
    );
    CREATE TABLE IF NOT EXISTS agent_artifacts (
      submission_id TEXT NOT NULL REFERENCES submissions(id),
      round INTEGER NOT NULL,
      feedback_id TEXT,
      hash TEXT NOT NULL,
      name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      caption TEXT,
      size INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (submission_id, round, hash)
    );
    CREATE TABLE IF NOT EXISTS agent_feedback_decisions (
      submission_id TEXT NOT NULL REFERENCES submissions(id),
      feedback_id TEXT NOT NULL,
      status TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (submission_id, feedback_id)
    );`);
  }

  config() {
    return normalizeConfig(this.#repository.settingValue("opencode-config"));
  }

  enqueue(submission, identity = submission.appinfo) {
    const config = this.config();
    const binding = matchBinding(config.bindings, identity);
    if (!binding) {
      const route = {
        openCodeProjectId: "",
        projectName: "",
        workingDirectory: "",
        agentId: "",
        agentName: "",
        application: identity ? {
          appId: identity.appId,
          projectId: identity.projectId ?? "",
          displayName: identity.displayName,
        } : null,
      };
      const progress = identity
        ? `未绑定应用 ${identity.displayName} (${identity.appId}${identity.projectId ? `/${identity.projectId}` : ""})`
        : "页面未声明 window.appinfo，需在控制中心绑定应用后派发";
      this.#db.prepare(`INSERT INTO agent_tasks (submission_id, scope, token, status, progress, updated_at)
        VALUES (?, ?, ?, 'unbound', ?, ?)`).run(submission.id, JSON.stringify(route), randomId(), progress, now());
      return;
    }
    const engine = findEngine(config, binding.engineId);
    const route = routeFromBinding(binding, identity, engine);
    const progress = config.enabled ? "等待主控 Agent 接收" : "自动处理未开启，已在队列中暂停";
    this.#db.prepare(`INSERT INTO agent_tasks (submission_id, scope, token, status, progress, updated_at)
      VALUES (?, ?, ?, 'queued', ?, ?)`).run(submission.id, JSON.stringify(route), randomId(), progress, now());
  }

  stats() {
    const rows = this.#db.prepare("SELECT status, count(*) AS count FROM agent_tasks GROUP BY status").all();
    const counts = Object.fromEntries(rows.map(({ status, count }) => [status, count]));
    const resolvedRows = this.#db.prepare(`
      SELECT t.round, t.updated_at AS resolvedAt, json_extract(s.snapshot, '$.createdAt') AS createdAt
      FROM agent_tasks t
      JOIN submissions s ON s.id = t.submission_id
      WHERE t.status = 'resolved'
    `).all();
    const firstRoundResolved = resolvedRows.filter((row) => row.round === 1).length;
    const durations = resolvedRows
      .map((row) => (Date.parse(row.resolvedAt) - Date.parse(row.createdAt)) / 60000)
      .filter((minutes) => Number.isFinite(minutes) && minutes >= 0);
    const avgResolutionMinutes = durations.length
      ? Math.round((durations.reduce((sum, v) => sum + v, 0) / durations.length) * 10) / 10
      : null;
    const storage = {
      submissions: this.#db.prepare("SELECT count(*) AS c FROM submissions").get().c,
      artifacts: this.#db.prepare("SELECT count(*) AS c FROM agent_artifacts").get().c,
      blobs: this.#db.prepare("SELECT count(*) AS c FROM submission_blobs").get().c,
      blobBytes: this.#db.prepare("SELECT coalesce(sum(length(bytes)), 0) AS b FROM submission_blobs").get().b,
      receipts: this.#db.prepare("SELECT count(*) AS c FROM receipts").get().c,
    };
    return {
      total: rows.reduce((sum, row) => sum + row.count, 0),
      counts,
      firstRoundPassRate: resolvedRows.length ? Math.round((firstRoundResolved / resolvedRows.length) * 100) : null,
      avgResolutionMinutes,
      storage,
    };
  }

  discoveredApps() {
    const config = this.config();
    const boundKeys = new Set(config.bindings.map((b) => JSON.stringify([b.appId, b.projectId ?? ""])));
    const rows = this.#db.prepare(`SELECT json_extract(snapshot, '$.appinfo') AS appinfo, count(*) AS submissions,
      max(json_extract(snapshot, '$.createdAt')) AS lastSeen
      FROM submissions WHERE json_extract(snapshot, '$.appinfo') IS NOT NULL
      GROUP BY json_extract(snapshot, '$.appinfo') ORDER BY lastSeen DESC LIMIT 50`).all();
    const found = new Map();
    for (const row of rows) {
      try {
        const info = JSON.parse(row.appinfo);
        if (!info?.appId) continue;
        const key = JSON.stringify([info.appId, info.projectId ?? ""]);
        if (boundKeys.has(key) || found.has(key)) continue;
        found.set(key, {
          appId: info.appId,
          projectId: info.projectId ?? "",
          displayName: info.displayName || info.appId,
          submissions: row.submissions,
          lastSeen: row.lastSeen,
        });
      } catch { /* ignore malformed historical rows */ }
    }
    return [...found.values()];
  }

  #hostSession(engine, route) {
    if (!engine?.url || !route?.openCodeProjectId) return null;
    const row = this.#db.prepare("SELECT session_id FROM agent_hosts WHERE scope=?")
      .get(hostScopeKey(engine.url, route));
    return row?.session_id ?? null;
  }

  #task(row) {
    if (!row) return null;
    const route = parseRoute(row.scope);
    const config = this.config();
    const engine = findEngine(config, route?.engineId);
    const hasRoute = hasRouteTarget(route);
    const destinationChanged = isDestinationChanged(config, route);
    const sessionId = hasRoute ? this.#hostSession(engine, route) : null;
    const sessionUrl = sessionId && engine?.url ? `${engine.url}/session/${sessionId}` : null;
    const updatedMs = Date.parse(row.updated_at);
    const ageMs = Number.isFinite(updatedMs) ? Math.max(0, Date.now() - updatedMs) : 0;
    const stalled = ["dispatched", "running"].includes(row.status) && ageMs >= 15 * 60 * 1000;
    const itemRows = this.#db.prepare("SELECT feedback_id, status FROM agent_feedback_decisions WHERE submission_id=?").all(row.submission_id);
    const itemDecisions = itemRows.length ? Object.fromEntries(itemRows.map((r) => [r.feedback_id, r.status])) : undefined;
    return {
      id: row.submission_id,
      status: row.status,
      progress: row.progress,
      summary: row.summary,
      round: row.round,
      note: row.note,
      updatedAt: row.updated_at,
      lastError: row.last_error,
      stalled,
      paused: row.status === "queued" && (!config.enabled || !engine?.url || !engine?.token || destinationChanged),
      application: route?.application ?? null,
      destination: hasRoute ? {
        engineId: engine?.id ?? route.engineId ?? "",
        engineName: engine?.name ?? route.engineName ?? "",
        projectName: route.projectName,
        workingDirectory: route.workingDirectory,
        agentName: route.agentName,
      } : null,
      ...(itemDecisions && { itemDecisions }),
      ...(sessionId && { sessionId, sessionUrl }),
    };
  }

  readBySubmission(id) {
    return this.#task(this.#db.prepare("SELECT * FROM agent_tasks WHERE submission_id=?").get(id));
  }

  summariesByRoot() {
    const rows = this.#db.prepare(`
      SELECT json_extract(s.snapshot, '$.rootId') AS rootId,
             json_extract(s.snapshot, '$.stamp') AS stamp,
             s.id AS submissionId,
             t.status, t.round, t.scope, t.updated_at,
             (SELECT count(*) FROM collaboration_replies r WHERE r.submission_id = s.id) AS replyCount
      FROM submissions s
      LEFT JOIN agent_tasks t ON t.submission_id = s.id
      ORDER BY s.rowid DESC
    `).all();
    const config = this.config();
    const byRoot = new Map();
    for (const row of rows) {
      const key = `${row.rootId}:${row.stamp}`;
      if (byRoot.has(key)) continue;
      const route = parseRoute(row.scope);
      const engine = findEngine(config, route?.engineId);
      const destinationChanged = isDestinationChanged(config, route);
      byRoot.set(key, {
        submissionId: row.submissionId,
        status: row.status ?? "unbound",
        round: row.round ?? 1,
        replyCount: row.replyCount ?? 0,
        paused: row.status === "queued" && (!config.enabled || !engine?.url || !engine?.token || destinationChanged),
        application: route?.application ?? null,
      });
    }
    return byRoot;
  }

  #row(token) {
    const row = this.#db.prepare("SELECT * FROM agent_tasks WHERE token=?").get(token);
    if (!row) throw new SubmissionError(404, "TASK_NOT_FOUND", "反馈任务链接无效或已失效");
    return row;
  }

  artifactsBySubmission(submissionId) {
    return this.#db.prepare(`
      SELECT submission_id, round, feedback_id, hash, name, mime_type, caption, size, created_at
      FROM agent_artifacts WHERE submission_id=? ORDER BY round DESC, rowid ASC
    `).all(submissionId).map((row) => ({
      round: row.round,
      feedbackId: row.feedback_id || null,
      hash: row.hash,
      name: row.name,
      mimeType: row.mime_type,
      caption: row.caption || "",
      size: row.size,
      createdAt: row.created_at,
      url: `/api/v1/library/artifacts/${row.hash}`,
    }));
  }

  artifactBlob(hash) {
    const meta = this.#db.prepare("SELECT mime_type, name FROM agent_artifacts WHERE hash=? LIMIT 1").get(hash);
    if (!meta) return null;
    const bytes = this.#repository.attachment(hash);
    if (!bytes) return null;
    return { mimeType: meta.mime_type, name: meta.name, bytes };
  }

  uploadArtifact(token, input, rawBytes) {
    const row = this.#row(token);
    const { requestId, round, name, mimeType, base64, caption = "", feedbackId = null } = input ?? {};
    if (typeof requestId !== "string" || !/^[\w-]{1,128}$/.test(requestId)) {
      throw new SubmissionError(400, "BAD_REQUEST", "请提供 1–128 位字母、数字、下划线或连字符组成的 requestId");
    }
    const reqHash = createHash("sha256").update(rawBytes).digest("hex");
    const previous = this.#db.prepare("SELECT * FROM agent_requests WHERE token=? AND request_id=?").get(token, requestId);
    if (previous) {
      if (previous.hash !== reqHash) throw new SubmissionError(409, "IDEMPOTENCY_KEY_REUSED", "该请求编号已用于其他内容");
      return JSON.parse(previous.result);
    }
    if (round !== row.round || !["unbound", "queued", "dispatched", "running"].includes(row.status)) conflict();
    const allowedMime = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedMime.includes(mimeType)) {
      throw new SubmissionError(400, "BAD_ARTIFACT", "验证截图仅支持 image/png、image/jpeg 或 image/webp");
    }
    if (typeof base64 !== "string" || !base64.trim()) {
      throw new SubmissionError(400, "BAD_ARTIFACT", "请提供有效的 base64 图片内容");
    }
    const bytes = Buffer.from(base64, "base64");
    if (!bytes.length || bytes.length > 5 * 1024 * 1024) {
      throw new SubmissionError(400, "BAD_ARTIFACT", "单张验证截图大小须在 1 B 至 5 MiB 之间");
    }
    const count = this.#db.prepare("SELECT count(*) AS count FROM agent_artifacts WHERE submission_id=? AND round=?")
      .get(row.submission_id, row.round)?.count ?? 0;
    if (count >= 12) {
      throw new SubmissionError(400, "BAD_ARTIFACT", "单轮最多上传 12 张验证截图");
    }
    if (feedbackId !== null && feedbackId !== undefined && feedbackId !== "") {
      const submission = this.#repository.submission(row.submission_id);
      if (!submission.feedback.some((item) => item.id === feedbackId)) {
        throw new SubmissionError(400, "BAD_ARTIFACT", "feedbackId 不属于本次提交");
      }
    }
    const safeName = (typeof name === "string" && name.trim() ? name.trim() : "verification.png").slice(0, 120);
    const safeCaption = typeof caption === "string" ? caption.trim().slice(0, 500) : "";
    const blobHash = createHash("sha256").update(bytes).digest("hex");
    const createdAt = now();
    this.#repository.storeBlob(blobHash, bytes);
    this.#db.prepare(`
      INSERT OR REPLACE INTO agent_artifacts (submission_id, round, feedback_id, hash, name, mime_type, caption, size, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(row.submission_id, row.round, feedbackId || null, blobHash, safeName, mimeType, safeCaption, bytes.length, createdAt);
    const result = {
      round: row.round,
      feedbackId: feedbackId || null,
      hash: blobHash,
      name: safeName,
      mimeType,
      caption: safeCaption,
      size: bytes.length,
      createdAt,
      url: `/api/v1/library/artifacts/${blobHash}`,
    };
    this.#db.prepare("INSERT INTO agent_requests VALUES (?, ?, ?, ?)").run(token, requestId, reqHash, JSON.stringify(result));
    return result;
  }

  read(token, baseUrl = "") {
    const row = this.#row(token);
    const submission = this.#repository.submission(row.submission_id);
    const origin = (baseUrl || this.config().annotationUrl || "").replace(/\/+$/, "");
    return {
      task: this.#task(row),
      submission: { ...submission, replies: this.#repository.replies(submission.id) },
      artifacts: this.artifactsBySubmission(submission.id),
      protocol: {
        round: row.round,
        requiredFeedbackIds: submission.feedback.map((item) => item.id),
        reportActions: ["progress", "blocked", "failed", "report"],
        ...(origin && {
          taskUrl: `${origin}/api/v1/agent/tasks/${row.token}`,
          artifactsUrl: `${origin}/api/v1/agent/tasks/${row.token}/artifacts`,
          guidesUrl: `${origin}/api/v1/agent/guides`,
          resolverGuideUrl: `${origin}/api/v1/agent/guides/resolver.md`,
          operatorGuideUrl: `${origin}/api/v1/agent/guides/operator.md`,
          targetContractUrl: `${origin}/api/v1/agent/guides/target-contract.md`,
        }),
      },
    };
  }

  handoff(submissionId, baseUrl) {
    const row = this.#db.prepare("SELECT * FROM agent_tasks WHERE submission_id=?").get(submissionId);
    if (!row) throw new SubmissionError(404, "TASK_NOT_FOUND", "找不到对应的反馈任务");
    const submission = this.#repository.submission(row.submission_id);
    const replies = this.#repository.replies(submission.id);
    const route = parseRoute(row.scope);
    const origin = baseUrl.replace(/\/+$/, "");
    const taskUrl = `${origin}/api/v1/agent/tasks/${row.token}`;
    const prompt = AgentTaskPrompt.forExternalHandoff({
      round: row.round,
      taskUrl,
      guidesBaseUrl: origin,
      route,
      submission,
      note: row.note,
      replies,
    });
    return {
      submissionId: row.submission_id,
      round: row.round,
      status: row.status,
      taskUrl,
      guidesUrl: `${origin}/api/v1/agent/guides`,
      prompt,
    };
  }

  attachment(token, hash) {
    const submission = this.#repository.submission(this.#row(token).submission_id);
    const attachment = submission.attachments.find((item) => item.hash === hash);
    if (!attachment) throw new SubmissionError(404, "ATTACHMENT_NOT_FOUND", "此提交未授权该附件");
    return { ...attachment, base64: this.#repository.attachment(hash).toString("base64") };
  }

  update(token, input, bytes) {
    const row = this.#row(token);
    const { requestId, action, progress, round } = input ?? {};
    if (typeof requestId !== "string" || !/^[\w-]{1,128}$/.test(requestId)) {
      throw new SubmissionError(400, "BAD_REQUEST", "请提供 1–128 位字母、数字、下划线或连字符组成的 requestId");
    }
    const hash = createHash("sha256").update(bytes).digest("hex");
    const previous = this.#db.prepare("SELECT * FROM agent_requests WHERE token=? AND request_id=?").get(token, requestId);
    if (previous) {
      if (previous.hash !== hash) throw new SubmissionError(409, "IDEMPOTENCY_KEY_REUSED", "该请求编号已用于其他内容");
      return JSON.parse(previous.result);
    }
    if (round !== row.round || !["unbound", "queued", "dispatched", "running"].includes(row.status)) conflict();
    if (action === "report" || action === "reply") {
      this.#reply(row, input);
    } else if (["progress", "blocked", "failed"].includes(action) && text(progress, 2000)) {
      const status = action === "progress" ? "running" : action;
      this.#db.prepare("UPDATE agent_tasks SET status=?, progress=?, updated_at=?, last_error=NULL WHERE token=?")
        .run(status, progress.trim(), now(), token);
    } else {
      throw new SubmissionError(400, "BAD_REQUEST", "无效操作或处理进度");
    }
    const result = this.#task(this.#row(token));
    this.#db.prepare("INSERT INTO agent_requests VALUES (?, ?, ?, ?)").run(token, requestId, hash, JSON.stringify(result));
    return result;
  }

  #reply(row, input) {
    const submission = this.#repository.submission(row.submission_id);
    const ids = new Set(submission.feedback.map((item) => item.id));
    const final = input.action === "report";
    const replies = final ? input.replies : [input];
    if ((final && (!text(input.summary, 10000) || !Array.isArray(replies) || replies.length !== ids.size)) ||
        replies.some((item) => !ids.delete(item?.feedbackId) || !text(item.body, 10000))) {
      throw new SubmissionError(400, "BAD_REPORT", "请使用本次提交的反馈编号；最终报告须含摘要及每条反馈的唯一回复");
    }
    for (const [index, reply] of replies.entries()) {
      this.#repository.reply({
        id: submission.id,
        stamp: submission.stamp,
        feedbackId: reply.feedbackId,
        round: row.round,
        body: reply.body.trim(),
        requestId: `agent_${row.round}_${input.requestId}_${index}`,
      });
    }
    if (final) {
      this.#db.prepare(`UPDATE agent_tasks SET status='review', progress='等待用户审查',
        summary=?, updated_at=?, last_error=NULL WHERE token=?`).run(input.summary.trim(), now(), row.token);
    }
  }

  decide(id, { round, action, note, feedbackId }) {
    const task = this.readBySubmission(id);
    if (!task || round !== task.round) conflict();
    if ((action === "resolve_item" || action === "reopen_item") && ["review", "resolved"].includes(task.status)) {
      const submission = this.#repository.submission(id);
      if (!submission?.feedback?.some((item) => item.id === feedbackId)) {
        throw new SubmissionError(400, "BAD_REQUEST", "feedbackId 不属于本次提交");
      }
      const itemStatus = action === "resolve_item" ? "resolved" : "open";
      this.#db.prepare(`
        INSERT OR REPLACE INTO agent_feedback_decisions (submission_id, feedback_id, status, updated_at)
        VALUES (?, ?, ?, ?)
      `).run(id, feedbackId, itemStatus, now());
      return;
    }
    if (action === "resolve" && task.status === "review") {
      this.#db.prepare("UPDATE agent_tasks SET status='resolved', progress='用户已确认解决', updated_at=? WHERE submission_id=?")
        .run(now(), id);
      return;
    }
    if (action === "dispatch" && task.status === "unbound") {
      const submission = this.#repository.submission(id);
      const config = this.config();
      const binding = matchBinding(config.bindings, submission?.appinfo);
      if (!binding) {
        throw new SubmissionError(400, "APP_NOT_BOUND", "请先在「应用与路由」中为该应用配置 OpenCode 绑定");
      }
      const engine = findEngine(config, binding.engineId);
      const route = routeFromBinding(binding, submission.appinfo, engine);
      this.#db.prepare(`UPDATE agent_tasks SET scope=?, status='queued', progress='等待主控 Agent 接收',
        token=?, prompt=NULL, message_id=NULL, attempts=0, updated_at=?, last_error=NULL WHERE submission_id=?`)
        .run(JSON.stringify(route), randomId(), now(), id);
      return;
    }
    const refreshScope = () => {
      const submission = this.#repository.submission(id);
      const config = this.config();
      const binding = matchBinding(config.bindings, submission?.appinfo);
      if (!binding) return null;
      return JSON.stringify(routeFromBinding(binding, submission.appinfo, findEngine(config, binding.engineId)));
    };
    const resetSession = action === "reset_session" && ["failed", "dispatched", "running", "blocked"].includes(task.status);
    if (resetSession) {
      const row = this.#db.prepare("SELECT scope FROM agent_tasks WHERE submission_id=?").get(id);
      const route = parseRoute(row?.scope);
      const config = this.config();
      const engine = findEngine(config, route?.engineId);
      if (engine?.url && route?.openCodeProjectId) {
        this.#db.prepare("DELETE FROM agent_hosts WHERE scope=?").run(hostScopeKey(engine.url, route));
      }
      const nextScope = refreshScope() ?? row?.scope;
      this.#db.prepare(`UPDATE agent_tasks SET scope=?, status='queued', progress='已重置主控会话，等待重新派发',
        token=?, note=?, prompt=NULL, message_id=NULL, summary=NULL, attempts=0, updated_at=?, last_error=NULL WHERE submission_id=?`)
        .run(nextScope, randomId(), task.note, now(), id);
      return;
    }
    const retry = action === "retry" && (["failed", "dispatched", "running"].includes(task.status) || (task.status === "queued" && task.paused));
    const followUp = action === "continue" && ["review", "blocked"].includes(task.status) && text(note, 10000);
    if (!retry && !followUp) conflict();
    const row = this.#db.prepare("SELECT scope FROM agent_tasks WHERE submission_id=?").get(id);
    const nextScope = refreshScope() ?? row?.scope;
    const nextRound = followUp ? task.round + 1 : task.round;
    this.#db.prepare(`UPDATE agent_tasks SET scope=?, status='queued', progress='等待主控 Agent 接收', round=?,
      token=?, note=?, prompt=NULL, message_id=NULL, summary=NULL, attempts=0, updated_at=?, last_error=NULL WHERE submission_id=?`)
      .run(nextScope, nextRound, randomId(), retry ? task.note : note.trim(), now(), id);
  }

  // Freeze the delivery intent before any network call. A retry uses exactly the same IDs and text.
  prepare() {
    const config = this.config();
    if (!config.enabled || !config.engines.length || !config.annotationUrl) return;
    const row = this.#db.prepare("SELECT * FROM agent_tasks WHERE status='queued' ORDER BY updated_at, rowid").all()
      .find((candidate) => !this.#task(candidate).paused);
    if (!row) return;
    const route = parseRoute(row.scope);
    if (!route?.openCodeProjectId) return;
    const engine = findEngine(config, route.engineId);
    if (!engine?.url || !engine?.token) return;
    const hostScope = hostScopeKey(engine.url, route);
    const host = this.#db.prepare("SELECT session_id FROM agent_hosts WHERE scope=?").get(hostScope);
    const sessionID = host?.session_id ?? `ses_${randomId()}`;
    if (!host) this.#db.prepare("INSERT INTO agent_hosts VALUES (?, ?)").run(hostScope, sessionID);
    const url = `${config.annotationUrl}/api/v1/agent/tasks/${row.token}`;
    const messageID = row.message_id ?? `msg_${randomId()}`;
    const submission = this.#repository.submission(row.submission_id);
    const prompt = row.prompt ?? AgentTaskPrompt.forDispatch({
      round: row.round,
      taskUrl: url,
      guidesBaseUrl: config.annotationUrl,
      route,
      submission,
      note: row.note,
    });
    this.#db.prepare("UPDATE agent_tasks SET attempts=attempts+1, prompt=?, message_id=? WHERE token=?")
      .run(prompt, messageID, row.token);
    return {
      config: {
        url: engine.url,
        token: engine.token,
        annotationUrl: config.annotationUrl,
        workingDirectory: route.workingDirectory,
        agentId: route.agentId,
      },
      project: {
        id: route.openCodeProjectId,
        name: route.projectName,
        canonical: route.workingDirectory,
      },
      sessionID,
      token: row.token,
      messageID,
      prompt,
      retry: row.attempts > 1,
      newHost: !host,
    };
  }

  current(job) {
    const config = this.config();
    const row = this.#db.prepare("SELECT * FROM agent_tasks WHERE token=? AND status='queued'").get(job.token);
    return config.enabled && row && !this.#task(row).paused;
  }

  dispatched(job) {
    this.#db.prepare(`UPDATE agent_tasks SET status='dispatched', progress='已投递至主控会话，等待进度',
      last_error=NULL, updated_at=? WHERE token=? AND status='queued'`).run(now(), job.token);
  }

  failed(job, message) {
    if (!this.current(job)) return;
    this.#db.prepare(`UPDATE agent_tasks SET status=CASE WHEN attempts>=3 THEN 'failed' ELSE 'queued' END,
      progress=CASE WHEN attempts>=3 THEN '派发失败' ELSE '派发未确认，将自动重试' END,
      last_error=?, updated_at=? WHERE token=?`).run(message, now(), job.token);
  }
}
