import { createHash, timingSafeEqual } from "node:crypto";
import { ResourceAddress } from "../extension/domain/resource-address.js";
import { Resource } from "../extension/domain/resource.js";
import { ResourceMarkdown } from "../extension/application/resource-markdown.js";
import { Attachment } from "../extension/domain/attachment.js";

export class CollaborationError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

export class Submission {
  static preview(value, root) {
    const { markdown, attachments, feedback } = Submission.publish(value, root);
    return { markdown, attachments: attachments.map(({ name, size }) => ({ name, size })), feedback };
  }

  static publish({ id, rootId, stamp, react, images }, root, store) {
    const resources = [];
    const attachments = [];
    const feedback = [];
    const feedbackIds = new Set();
    const visit = (address, node) => {
      const { kind, data, relations } = Resource.view(new Resource(node));
      if (Attachment.supports(kind)) {
        if (!images) return false;
        const attachment = new Attachment(kind, data);
        const bytes = Buffer.from(attachment.content, "base64");
        const hash = createHash("sha256").update(bytes).digest("hex");
        store?.(hash, bytes);
        attachments.push({ hash, address: address.snapshot(), name: data.name || attachment.filename(address), mimeType: data.mimeType, size: bytes.length });
      }
      const { content, original, ...metadata } = data;
      if (kind === "dom-element" && !react) delete metadata.diagnostic;
      const entry = { address: address.snapshot(), kind, data: metadata, relations: [] };
      resources.push(entry);
      if (kind === "annotation") {
        if (!metadata.feedbackId?.trim() || feedbackIds.has(metadata.feedbackId)) {
          metadata.feedbackId = `annotation:${address.key}`;
          while (feedbackIds.has(metadata.feedbackId)) metadata.feedbackId += ":";
        }
        feedbackIds.add(metadata.feedbackId);
        feedback.push({ id: metadata.feedbackId, address: entry.address });
      }
      for (const edge of node.relations) {
        if (edge.kind === "owns" && visit(address.child(edge.localId), edge.resource)) {
          entry.relations.push({ kind: "owns", localId: edge.localId });
        }
      }
      entry.relations.push(...relations.filter(({ kind }) => kind === "annotates"));
      return true;
    };
    const address = new ResourceAddress(rootId);
    visit(address, root);
    const allowed = new Set(resources.map(({ address }) => ResourceAddress.from(address).key));
    for (const entry of resources) entry.relations = entry.relations.filter(({ kind, target }) =>
      kind === "owns" || allowed.has(ResourceAddress.from(target).key));
    return { id, stamp, rootId, sharing: { images, react }, createdAt: new Date().toISOString(), feedback, attachments, resources,
      markdown: new ResourceMarkdown(address, resources, null, { published: true }).render() };
  }
}

const tools = {
  list_submissions: { description: "List submitted feedback after an event cursor.", properties: { after: { type: "integer", minimum: 0 } }, required: [] },
  get_submission: { description: "Read the immutable submitted feedback and allowed attachments.", properties: { id: { type: "string" } }, required: ["id"] },
  read_attachment: { description: "Read a content hash authorized by a submission.", properties: { id: { type: "string" }, hash: { type: "string" } }, required: ["id", "hash"] },
  reply_to_feedback: { description: "Reply to a feedback ID on a specific submission version.", properties: {
    id: { type: "string" }, feedbackId: { type: "string" }, stamp: { type: "string" }, body: { type: "string" }, requestId: { type: "string" },
  }, required: ["id", "feedbackId", "stamp", "body", "requestId"] },
};

export class Collaboration {
  #repository;
  #token;
  #webhook;
  #webhookToken;
  #timer;
  #delivering = false;
  #streams = new Set();

  constructor(repository, { token, webhook, webhookToken }) {
    this.#repository = repository;
    this.#token = token;
    this.#webhook = webhook && new URL(webhook);
    if (this.#webhook && !["http:", "https:"].includes(this.#webhook.protocol)) throw new Error("Invalid webhook URL");
    this.#webhookToken = webhookToken;
  }

  start(server) {
    this.#timer = setInterval(() => void this.#tick(), 1000).unref();
    server.on("close", () => clearInterval(this.#timer));
    server.on("connection", (socket) => socket.once("close", () => {
      for (const stream of this.#streams) if (stream.response.socket === socket) this.#streams.delete(stream);
    }));
  }

  #authorize(request) {
    const supplied = Buffer.from(request.headers.authorization ?? "");
    const expected = Buffer.from(`Bearer ${this.#token}`);
    if (!this.#token || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      throw new CollaborationError(401, "UNAUTHORIZED", "A collaboration token is required");
    }
  }

  async route(request, response, read) {
    const path = request.url;
    if (!((request.method === "POST" && path === "/mcp") || (request.method === "GET" && path === "/api/v1/events"))) return false;
    this.#authorize(request);
    const origin = request.headers.origin;
    if (origin && origin !== `http://${request.headers.host}`) throw new CollaborationError(403, "FORBIDDEN", "Invalid origin");
    if (path === "/mcp") {
      if (request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
        throw new CollaborationError(415, "BAD_REQUEST", "Expected application/json");
      }
      const { body } = await read(request);
      const result = await this.#rpc(body);
      if (!result) response.writeHead(202).end();
      else response.end(JSON.stringify(result));
    } else {
      const after = Number(request.headers["last-event-id"] ?? 0);
      if (!Number.isSafeInteger(after) || after < 0) throw new CollaborationError(400, "BAD_REQUEST", "Invalid event cursor");
      response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      response.write(": connected\n\n");
      const stream = { response, after };
      this.#streams.add(stream);
      response.once("close", () => this.#streams.delete(stream));
    }
    return true;
  }

  async #rpc(body) {
    const id = body?.id ?? null;
    const error = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
    if (body?.jsonrpc !== "2.0" || typeof body.method !== "string") return error(-32600, "Invalid request");
    if (!Object.hasOwn(body, "id")) return undefined;
    let result;
    switch (body.method) {
      case "initialize": {
        const supported = ["2025-11-25", "2025-06-18", "2025-03-26"];
        const requested = body.params?.protocolVersion;
        result = { protocolVersion: supported.includes(requested) ? requested : supported[0],
          capabilities: { tools: {} }, serverInfo: { name: "annotation-all", version: "1.0.0" } };
        break;
      }
      case "ping": result = {}; break;
      case "tools/list":
        result = { tools: Object.entries(tools).map(([name, { description, properties, required }]) =>
          ({ name, description, inputSchema: { type: "object", properties, required, additionalProperties: false } })) };
        break;
      case "tools/call": {
        const name = body.params?.name;
        if (!Object.hasOwn(tools, name)) return error(-32602, "Unknown tool");
        const args = body.params.arguments ?? {};
        try {
          for (const key of tools[name].required) if (typeof args[key] !== "string" || !args[key].trim()) throw new Error(`Invalid ${key}`);
          const value = await this.#repository.request(name === "reply_to_feedback", () => this.#execute(name, args));
          result = { content: [{ type: "text", text: JSON.stringify(value) }] };
        } catch (cause) { result = { isError: true, content: [{ type: "text", text: cause.message }] }; }
        break;
      }
      default: return error(-32601, "Method not found");
    }
    return { jsonrpc: "2.0", id, result };
  }

  #execute(name, { id, after = 0, hash, feedbackId, stamp, body, requestId }) {
    if (name === "list_submissions") {
      if (!Number.isSafeInteger(after) || after < 0) throw new Error("Invalid event cursor");
      return this.#repository.events(after, "submission.created");
    }
    const submission = this.#repository.submission(id);
    if (!submission) throw new Error("Submission not found");
    if (name === "get_submission") return { ...submission, replies: this.#repository.replies(id) };
    if (name === "read_attachment") {
      const attachment = submission.attachments.find((item) => item.hash === hash);
      if (!attachment) throw new Error("Attachment is not authorized for this submission");
      return { ...attachment, base64: this.#repository.attachment(hash).toString("base64") };
    }
    if (stamp !== submission.stamp || !submission.feedback.some(({ id }) => id === feedbackId)) throw new Error("Feedback version not found");
    if (body.length > 10000 || requestId.length > 128) throw new Error("Reply exceeds its size limit");
    return this.#repository.reply({ id, feedbackId, stamp, body, requestId });
  }

  async #tick() {
    for (const stream of this.#streams) {
      if (stream.busy || stream.response.writableNeedDrain) continue;
      stream.busy = true;
      try {
        const events = await this.#repository.request(false, () => this.#repository.events(stream.after));
        for (const event of events) {
          const ready = stream.response.write(`id: ${event.sequence}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
          stream.after = event.sequence;
          if (!ready) break;
        }
      } catch { stream.response.destroy(); }
      finally { stream.busy = false; }
    }
    if (!this.#webhook || this.#delivering) return;
    this.#delivering = true;
    try {
      const key = `webhook:${createHash("sha256").update(this.#webhook.href).digest("hex")}`;
      const events = await this.#repository.request(false, () => this.#repository.transact("readonly", async (records) =>
        this.#repository.events((await records.setting(key)) ?? 0)));
      for (const event of events) {
        const reply = await fetch(this.#webhook, { method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
          headers: { "Content-Type": "application/json", "Idempotency-Key": String(event.sequence),
            ...(this.#webhookToken && { Authorization: `Bearer ${this.#webhookToken}` }) }, body: JSON.stringify(event) });
        await reply.body?.cancel();
        if (!reply.ok) break;
        await this.#repository.request(true, () => this.#repository.transact("readwrite", (records) => records.setting(key, event.sequence)));
      }
    } catch { /* The committed cursor makes the next delivery attempt safe. */ }
    finally { this.#delivering = false; }
  }
}
