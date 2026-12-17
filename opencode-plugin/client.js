import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { randomBytes } from "node:crypto";

const taskUrlPattern = /^https?:\/\/[^/\s]+\/api\/v1\/agent\/tasks\/[A-Za-z0-9]{12}$/;
const hashPattern = /^[a-f0-9]{64}$/;

function requireTaskUrl(taskUrl) {
  if (typeof taskUrl !== "string" || !taskUrlPattern.test(taskUrl.trim())) {
    throw new Error("Invalid Annotation All taskUrl: expected http(s)://<host>/api/v1/agent/tasks/<12-char-id>");
  }
  return taskUrl.trim();
}

function safeFilename(name, fallback) {
  const base = basename(String(name || fallback)).replace(/[^A-Za-z0-9._-]/g, "_");
  return base || fallback;
}

function defaultRequestId(prefix) {
  return `${prefix}_${randomBytes(6).toString("hex")}`;
}

function inferImageMime(filePath) {
  const ext = extname(String(filePath || "")).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return null;
}

export class AnnotationTaskClient {
  #fetch;
  #downloadRoot;

  constructor({ fetchImpl = fetch, downloadRoot = join(tmpdir(), "annotation-all-attachments") } = {}) {
    this.#fetch = fetchImpl;
    this.#downloadRoot = downloadRoot;
  }

  async #request(url, body) {
    const response = await this.#fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: { Accept: "application/json", ...(body !== undefined && { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = payload?.error?.message || `HTTP ${response.status}`;
      const code = payload?.error?.code || "HTTP_ERROR";
      const error = new Error(`${code}: ${message}`);
      error.status = response.status;
      error.code = code;
      throw error;
    }
    return payload?.value;
  }

  async getTask(taskUrl) {
    const url = requireTaskUrl(taskUrl);
    const data = await this.#request(url);
    return {
      task: data.task,
      submission: {
        id: data.submission.id,
        rootId: data.submission.rootId,
        stamp: data.submission.stamp,
        appinfo: data.submission.appinfo,
        createdAt: data.submission.createdAt,
        feedback: data.submission.feedback,
        attachments: data.submission.attachments,
        markdown: data.submission.markdown,
        replies: data.submission.replies,
      },
      ...(data.protocol && { protocol: data.protocol }),
    };
  }

  async downloadAttachment(taskUrl, hash, destDir = this.#downloadRoot) {
    const url = requireTaskUrl(taskUrl);
    if (typeof hash !== "string" || !hashPattern.test(hash)) {
      throw new Error("Invalid attachment hash: expected 64-char hex sha256");
    }
    const attachment = await this.#request(`${url}/attachments/${hash}`);
    const bytes = Buffer.from(attachment.base64, "base64");
    const filename = safeFilename(attachment.name, `${hash.slice(0, 12)}.bin`);
    await mkdir(destDir, { recursive: true });
    const filePath = join(destDir, `${hash.slice(0, 8)}-${filename}`);
    await writeFile(filePath, bytes);
    return {
      path: filePath,
      name: attachment.name,
      mimeType: attachment.mimeType,
      size: bytes.length,
      hash: attachment.hash,
    };
  }

  async reportProgress(taskUrl, { round, action = "progress", progress, requestId } = {}) {
    const url = requireTaskUrl(taskUrl);
    if (!Number.isInteger(round) || round <= 0) throw new Error("round must be a positive integer");
    if (!["progress", "blocked", "failed"].includes(action)) {
      throw new Error("action must be progress, blocked, or failed");
    }
    if (typeof progress !== "string" || !progress.trim()) throw new Error("progress text is required");
    return this.#request(url, {
      round,
      action,
      progress: progress.trim(),
      requestId: requestId || defaultRequestId(action),
    });
  }

  async uploadArtifact(taskUrl, { round, filePath, name, mimeType, caption = "", feedbackId, requestId } = {}) {
    const url = requireTaskUrl(taskUrl);
    if (!Number.isInteger(round) || round <= 0) throw new Error("round must be a positive integer");
    if (typeof filePath !== "string" || !filePath.trim()) throw new Error("filePath is required");
    const resolvedMime = mimeType || inferImageMime(filePath);
    if (!["image/png", "image/jpeg", "image/webp"].includes(resolvedMime)) {
      throw new Error("mimeType must be image/png, image/jpeg, or image/webp");
    }
    const bytes = await readFile(filePath);
    if (!bytes.length || bytes.length > 5 * 1024 * 1024) {
      throw new Error("artifact size must be between 1 byte and 5 MiB");
    }
    return this.#request(`${url}/artifacts`, {
      round,
      name: name || basename(filePath),
      mimeType: resolvedMime,
      base64: bytes.toString("base64"),
      caption,
      ...(feedbackId && { feedbackId }),
      requestId: requestId || defaultRequestId("artifact"),
    });
  }

  async submitReport(taskUrl, { round, summary, replies, requestId } = {}) {
    const url = requireTaskUrl(taskUrl);
    if (!Number.isInteger(round) || round <= 0) throw new Error("round must be a positive integer");
    if (typeof summary !== "string" || !summary.trim()) throw new Error("summary is required");
    if (!Array.isArray(replies) || !replies.length) throw new Error("replies must be a non-empty array");
    return this.#request(url, {
      round,
      action: "report",
      summary: summary.trim(),
      replies,
      requestId: requestId || defaultRequestId("report"),
    });
  }
}
