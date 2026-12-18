import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { ResourceLibrary } from "../extension/application/resource-library.js";
import { ResourceAddress } from "../extension/domain/resource-address.js";
import { randomId } from "../extension/domain/random-id.js";
import { Attachment } from "../extension/domain/attachment.js";
import { dispatchLibrary, libraryCommand, libraryContract } from "../extension/application/library-contract.js";
import { SqliteResourceRepository } from "./repository.mjs";
import { SubmissionError } from "./submission.mjs";
import { agentRequest, lanAddress, PendingPairs, startDispatch } from "./agent-api.mjs";
import { agentGuideCatalog } from "./agent-guide.mjs";
import { ServerEventBus } from "./event-bus.mjs";
import { OpenCodeError } from "./opencode.mjs";

const libraryErrorStatus = new Map([
  ["BAD_REQUEST", 400], ["RESOURCE_NOT_FOUND", 404], ["VERSION_CONFLICT", 409], ["INVALID_RESOURCE", 422],
]);
const libraryAssets = new Map([
  ["/library/", ["../extension/library/index.html", "text/html; charset=utf-8"]],
  ["/ui-build/library.js", ["../extension/ui-build/library.js", "text/javascript; charset=utf-8"]],
]);

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function readRequest(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 32 * 1024 * 1024) {
      request.resume();
      throw new HttpError(413, "PAYLOAD_TOO_LARGE", "请求不能超过 32 MiB");
    }
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  try { return { bytes, body: JSON.parse(bytes.toString("utf8")) }; }
  catch { throw new HttpError(400, "BAD_REQUEST", "请求必须是 JSON"); }
}

export function createLibraryServer({ filename }) {
  const repository = new SqliteResourceRepository(filename);
  const pairs = new PendingPairs();
  const events = new ServerEventBus();
  const library = new ResourceLibrary(repository);
  const ready = repository.request(true, () => repository.transact("readwrite", async (records) => {
    for (const { rootId } of await records.headers()) new ResourceAddress(rootId);
    if (!await records.setting("replica-identity")) await records.setting("replica-identity", randomId());
  }));
  ready.catch(() => {});

  let dispatcher = null;

  async function handle(request) {
    if (request.url.startsWith("/api/v1/opencode/") || request.url.startsWith("/api/v1/agent/")) {
      await ready;
      return JSON.stringify({
        value: await agentRequest(repository, request, readRequest, pairs, library, () => dispatcher?.wake(), (event, payload) => events.publish(event, payload)),
      });
    }
    if (request.method !== "POST" || request.url !== "/api/v1/library") {
      request.resume();
      throw new HttpError(404, "NOT_FOUND", "接口不存在");
    }
    if (request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
      request.resume();
      throw new HttpError(400, "BAD_REQUEST", "请发送 application/json 请求");
    }
    const { bytes, body } = await readRequest(request);
    const command = libraryCommand(body);
    if (Object.values(libraryContract.pageDraft).includes(command)) throw new HttpError(404, "NOT_FOUND", "接口不存在");
    const { write } = command;
    const key = request.headers["idempotency-key"];
    if (write && !/^[\w-]{1,128}$/.test(key ?? "")) throw new HttpError(400, "BAD_REQUEST", "写入需要 Idempotency-Key");
    const hash = write && createHash("sha256").update(bytes).digest("hex");
    await ready;
    return repository.request(write, async () => {
      const previous = write && repository.receipt(key);
      if (previous) {
        if (previous.request_hash !== hash) throw new HttpError(409, "IDEMPOTENCY_KEY_REUSED", "此请求键已用于其他内容");
        return previous.response;
      }
      const value = command === libraryContract.resource.format
        ? await library.format(body.args[0], `http://${request.headers.host}`)
        : await dispatchLibrary(library, body, command);
      const response = JSON.stringify({ value });
      if (write) {
        repository.recordReceipt(key, hash, response);
        events.publish("library.changed", { operation: body.operation });
      }
      if (write && ["submit", "submitPageDraft", "applyReplicaChange", "agentTaskDecision"].includes(body.operation)) {
        dispatcher?.wake();
        events.publish("task.changed", { operation: body.operation });
      }
      return response;
    });
  }

  const server = createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    try {
      const address = request.socket.localAddress.replace(/^::ffff:/, "");
      const host = request.socket.localPort === 80 ? address : `${address}:${request.socket.localPort}`;
      const reqHost = request.headers.host ?? "";
      const reqHostName = reqHost.split(":")[0];
      const reqPort = Number(reqHost.split(":")[1] || 80);
      const validLocalHostname = (reqHostName === "localhost" || /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:local|lan)$/i.test(reqHostName)) &&
        reqPort === request.socket.localPort;
      if ((reqHost !== host && !validLocalHostname) || (address !== "127.0.0.1" && !lanAddress(address))) {
        request.resume();
        throw new HttpError(400, "BAD_REQUEST", "请使用服务的本机或局域网 IP 访问素材库");
      }
      const origin = request.headers.origin;
      const extension = (address === "127.0.0.1" || lanAddress(address)) && request.url === "/api/v1/library" && origin?.startsWith("chrome-extension://");
      if (origin && origin !== `http://${reqHost}` && !extension) throw new HttpError(403, "FORBIDDEN", "跨站请求被拒绝");
      if (request.method === "GET" && ["/", "/library"].includes(request.url)) {
        response.writeHead(308, { Location: "/library/" }).end();
        return;
      }
      if (request.method === "GET" && request.url.split("?")[0] === "/api/v1/events") {
        events.subscribe(response);
        return;
      }
      const guideRawMatch = request.method === "GET" && request.url.split("?")[0].match(/^\/api\/v1\/agent\/guides\/([A-Za-z0-9_-]+\.(?:md|d\.ts|js))$/);
      if (guideRawMatch) {
        const guide = await agentGuideCatalog.get(guideRawMatch[1], `http://${host}`);
        if (!guide) throw new HttpError(404, "GUIDE_NOT_FOUND", "找不到指定的 Agent 指南");
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Content-Type", guide.mimeType);
        response.end(guide.content);
        return;
      }
      const artifactMatch = request.method === "GET" && request.url.split("?")[0].match(/^\/api\/v1\/library\/artifacts\/([a-f0-9]{64})$/);
      if (artifactMatch) {
        await ready;
        const artifact = await repository.request(false, () => repository.agentTasks.artifactBlob(artifactMatch[1]));
        if (!artifact) throw new HttpError(404, "RESOURCE_NOT_FOUND", "找不到验证截图");
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Content-Type", artifact.mimeType);
        response.setHeader("Cache-Control", "private, max-age=31536000, immutable");
        response.end(artifact.bytes);
        return;
      }
      const prefix = "/api/v1/library/resources/";
      if (request.method === "GET" && request.url.startsWith(prefix)) {
        let resourceAddress;
        const path = request.url.slice(prefix.length);
        const extensionMatch = path.match(/\.([a-z0-9]{1,12})$/)?.[1];
        const suffix = extensionMatch && !/^\d+$/.test(extensionMatch) ? extensionMatch : undefined;
        try { resourceAddress = ResourceAddress.parse(suffix ? path.slice(0, -suffix.length - 1) : path); }
        catch { throw new HttpError(400, "BAD_REQUEST", "无效的素材地址"); }
        await ready;
        const value = await repository.request(false, () => library.open(resourceAddress));
        if (value.state === "missing") throw new HttpError(404, "RESOURCE_NOT_FOUND", "找不到素材");
        response.setHeader("X-Content-Type-Options", "nosniff");
        if (suffix) {
          const { kind, data } = value.resource;
          const attachment = Attachment.supports(kind) && new Attachment(kind, data);
          if (attachment?.extension !== suffix) throw new HttpError(404, "RESOURCE_NOT_FOUND", "找不到附件");
          response.setHeader("Content-Type", attachment.contentType);
          if (!attachment.inline) response.setHeader("Content-Disposition", `attachment; filename="${attachment.filename(resourceAddress)}"`);
          response.end(Buffer.from(attachment.content, "base64"));
          return;
        }
        response.end(JSON.stringify({ value }));
        return;
      }
      const asset = request.method === "GET" && libraryAssets.get(request.url);
      if (asset) {
        const [path, mimeType] = asset;
        const content = await readFile(new URL(path, import.meta.url)).catch((error) => {
          if (error.code !== "ENOENT") throw error;
          throw new HttpError(503, "BUILD_REQUIRED", "请先运行 npm run build 构建控制中心界面");
        });
        response.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Content-Type", mimeType);
        response.end(content);
        return;
      }
      response.end(await handle(request));
    } catch (error) {
      const status = error instanceof HttpError || error instanceof SubmissionError || error instanceof OpenCodeError
        ? error.status : libraryErrorStatus.get(error.code);
      if (!status) console.error(error);
      response.statusCode = status ?? 500;
      response.end(JSON.stringify({
        error: status ? { code: error.code, message: error.message } : { code: "INTERNAL_ERROR", message: "服务器无法完成素材库操作" },
      }));
    }
  });
  dispatcher = startDispatch(server, repository, ready, (payload) => events.publish("task.changed", payload));
  const originalClose = server.close.bind(server);
  server.close = (callback) => {
    events.close();
    return originalClose(callback);
  };
  server.on("close", () => {
    events.close();
    repository.close();
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.ANNOTATION_PORT ?? 4400);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("ANNOTATION_PORT 必须在 1–65535 之间");
  const server = createLibraryServer({ filename: process.env.ANNOTATION_DB ?? "annotation-library.sqlite" });
  const host = process.env.HOST ?? "127.0.0.1";
  server.listen(port, host, () => console.log(`Annotation All control center: http://${host}:${port}/library/`));
}
