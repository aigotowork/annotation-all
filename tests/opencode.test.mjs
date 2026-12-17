import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { createLibraryServer } from "../server/index.mjs";
import { lanAddress } from "../server/agent-api.mjs";
import { connectLibrary } from "../extension/application/library-client.js";
import { httpLibraryTransport } from "../extension/infrastructure/server-library.js";

const ip = Object.values(networkInterfaces()).flat().find(item => lanAddress(item.address))?.address;
const close = server => new Promise(resolve => server.close(resolve));
const listen = (server, port = 0) => new Promise(resolve => server.listen(port, ip, () => resolve(`http://${ip}:${server.address().port}`)));
const sharing = { images: true, react: false };

async function json(url, body, status = 200, method = body ? "POST" : "GET") {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json", Connection: "close" }, body: JSON.stringify(body) });
  const payload = await response.json();
  assert.equal(response.status, status, JSON.stringify(payload.error));
  return payload.value;
}

async function until(check) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return;
    await delay(75);
  }
  assert.fail("OpenCode dispatch did not reach expected state");
}

test("one-time OpenCode pairing keeps the session server-side and activation explicit across restarts", async t => {
  const dir = await mkdtemp(join(tmpdir(), "annotation-pair-"));
  const filename = join(dir, "library.sqlite");
  const bind = server => new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`)));
  let redeemed = false;
  const mock = createServer((request, response) => {
    const send = data => response.end(JSON.stringify(data));
    if (request.url === "/auth/connect/example") {
      if (redeemed) return response.writeHead(401).end();
      redeemed = true;
      return send({ token: "paired-session" });
    }
    if (request.url === "/api/info") return send({ version: "2.5.1" });
    if (request.url === "/api/project") return send([{ id: "one", canonical: "/work/one" }, { id: "two", canonical: "/work/two" }]);
    if (request.url.startsWith("/api/agent?")) return send({ data: [{ id: "build", name: "Build", mode: "primary", hidden: false }] });
    response.writeHead(404).end();
  });
  let server = createLibraryServer({ filename });
  t.after(async () => {
    await Promise.all([close(server), close(mock)]);
    await rm(dir, { recursive: true, force: true });
  });
  const url = await bind(mock);
  const api = `${await bind(server)}/api/v1/opencode`;
  const link = `${url}/auth/connect/example`;
  await json(`${api}/pair`, { link: `${link}?invalid=true` }, 400);
  const paired = await json(`${api}/pair`, { link });
  assert.match(paired.pairId, /^[A-Za-z0-9]{12}$/);
  assert.equal(paired.projectId, "");
  assert.doesNotMatch(JSON.stringify(paired), /paired-session|\/work\/|auth\/connect/);
  await json(`${api}/pair`, { link }, 400);
  assert.equal((await json(`${api}/config`)).enabled, false);
  assert.equal((await json(`${api}/agents`, { pairId: paired.pairId, projectId: "one" }))[0].id, "build");
  const saved = await json(`${api}/config`, { pairId: paired.pairId, enabled: false }, 200, "PUT");
  assert.deepEqual(saved, {
    enabled: false,
    annotationUrl: "",
    bindings: [],
    engines: [{ id: "default", name: new URL(url).host, url, paired: true }],
    paired: true,
  });
  assert.doesNotMatch(JSON.stringify(saved), /paired-session|auth\/connect/);
  await json(`${api}/agents`, { pairId: paired.pairId, projectId: "one" }, 400);
  await close(server);
  server = createLibraryServer({ filename });
  const reopened = `${await bind(server)}/api/v1/opencode`;
  assert.deepEqual(await json(`${reopened}/config`), saved);
  assert.equal((await json(`${reopened}/test`, { paired: true, projectId: "one" })).projectId, "one");
});

test("LAN OpenCode host recovers a lost acknowledgement, exposes overview/sessionUrl, dispatches unbound tasks, and decouples token on re-pair", {
  skip: !ip && "requires a LAN IPv4 interface",
}, async t => {
  const dir = await mkdtemp(join(tmpdir(), "annotation-agent-"));
  const filename = join(dir, "library.sqlite");
  const messages = [];
  let redeemed = false;
  let repaired = false;
  let activeToken = null;
  let session;
  let creations = 0;
  let lostAcknowledgement = false;
  const mock = createServer(async (request, response) => {
    const path = new URL(request.url, "http://example.test");
    const send = value => response.end(JSON.stringify(value));
    if (path.pathname === "/auth/connect/example") {
      assert.equal(request.headers.authorization, undefined);
      if (redeemed) return response.writeHead(401).end();
      redeemed = true;
      activeToken = "paired-session";
      return send({ token: activeToken });
    }
    if (path.pathname === "/auth/connect/repair") {
      assert.equal(request.headers.authorization, undefined);
      if (repaired) return response.writeHead(401).end();
      repaired = true;
      activeToken = "repaired-session";
      return send({ token: activeToken });
    }
    assert.equal(request.headers.authorization, activeToken ? `Basic ${Buffer.from(`opencode:${activeToken}`).toString("base64")}` : undefined);
    if (path.pathname === "/api/info") return send({ version: "2.5.1" });
    if (path.pathname === "/api/project") return send([{ id: "project", canonical: "/private/work/project", name: "Orders" }]);
    if (path.pathname === "/api/agent") {
      assert.ok(["/private/work/project", "/private/work/project/apps/orders"].includes(path.searchParams.get("location[directory]")));
      return send({ data: ["primary", "subagent"].map(mode => ({ mode, id: mode, name: mode, hidden: false })) });
    }
    if (request.method === "POST") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks));
      if (path.pathname === "/api/session") {
        creations++;
        session = { ...body, projectID: "project" };
        return send({ data: session });
      }
      assert.ok(path.pathname.startsWith(`/api/session/${session.id}/prompt`));
      const item = { id: body.id, sessionID: session.id, type: "user", payload: { text: body.text } };
      if (!messages.some(message => message.id === item.id)) messages.push(item);
      if (messages.length === 1 && !lostAcknowledgement) {
        lostAcknowledgement = true;
        return response.destroy();
      }
      return send({ data: item });
    }
    if (path.pathname === `/api/session/${session?.id}`) return send({ data: session });
    if (path.pathname.endsWith("/inbox")) return send({ data: messages });
    const requestedMessage = path.pathname.match(/\/message\/(msg_[A-Za-z0-9]{12})$/)?.[1];
    if (requestedMessage) {
      const message = messages.find(item => item.id === requestedMessage);
      if (message) return send({ data: { id: message.id, type: "user", text: message.payload.text } });
    }
    response.writeHead(404).end();
  });
  const url = await listen(mock);
  let server = createLibraryServer({ filename });
  t.after(async () => {
    if (server.listening) await close(server);
    await close(mock);
    await rm(dir, { recursive: true, force: true });
  });
  const annotationUrl = await listen(server);
  const api = `${annotationUrl}/api/v1/opencode`;
  const library = connectLibrary(httpLibraryTransport({ endpoint: `${annotationUrl}/api/v1/library` }));
  const config = { url, annotationUrl, enabled: true, bindings: [{ appId: "com.example.orders", projectId: "", displayName: "Orders", projectName: "Orders", agentName: "primary",
    openCodeProjectId: "project", workingDirectory: "/private/work/project", agentId: "primary" }] };
  const save = (patch, status) => json(`${api}/config`, { ...config, paired: true, ...patch }, status, "PUT");
  assert.equal((await json(`${api}/config`)).enabled, false);
  assert.deepEqual(await json(`${api}/test`, { url }), { version: "2.5.1", projects: [{ id: "project", name: "Orders" }] });
  const linked = await json(`${api}/pair`, { link: `${url}/auth/connect/example` });
  const paired = { pairId: linked.pairId };
  assert.deepEqual(await json(`${api}/agents`, { ...paired, projectId: "project" }), [{ id: "primary", name: "primary" }]);
  await json(`${api}/bindings`, { ...paired, bindings: config.bindings }, 200, "PUT");
  await save({});
  await json(`${api}/bindings`, { bindings: [{ ...config.bindings[0], workingDirectory: "/private/work/project/../outside" }] }, 400, "PUT");
  await save({ paired: false, url: "http://example.com:4096" }, 400);
  await save({ bindings: [{ ...config.bindings[0], agentId: "subagent" }] }, 400);
  await save({});
  const root = await library.publish({ kind: "page-feedback", data: { title: "Orders", url: "http://127.0.0.1:4000", viewport: { width: 1280, height: 800 },
    appinfo: { schemaVersion: 1, appId: "com.example.orders", displayName: "Orders" } }, relations: [
    { kind: "owns", localId: "10", resource: { kind: "annotation", data: { body: "Order", feedbackId: "a" } } },
    { kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "Spacing", feedbackId: "b" } } },
    { kind: "owns", localId: "2", resource: { kind: "file", data: { name: "one.txt", mimeType: "text/plain", content: "YQ==" } } },
  ] });
  const first = await root.submit(sharing);
  assert.equal(first.id, (await root.submit(sharing)).id);
  assert.equal((await json(`${api}/stats`)).total, 1);
  await until(() => messages.length === 1);
  assert.match(session.id, /^ses_[A-Za-z0-9]{12}$/);
  const port = server.address().port;
  await close(server);
  server = createLibraryServer({ filename });
  await listen(server, port);
  assert.equal((await json(`${api}/config`)).enabled, true);
  await until(async () => (await root.delivery()).task.status === "dispatched");
  const dispatched = await root.delivery();
  assert.equal(dispatched.task.sessionId, session.id);
  assert.equal(dispatched.task.sessionUrl, `${url}/session/${session.id}`);
  assert.equal(messages.filter(message => message.payload.text.includes("第 1 轮")).length, 1);
  const link = index => messages[index].payload.text.match(/http:\/\/[^/\s]+\/api\/v1\/agent\/tasks\/[A-Za-z0-9]{12}/)[0];
  const task = link(0);
  assert.match(messages[0].id, /^msg_[A-Za-z0-9]{12}$/);
  assert.match(new URL(task).pathname, /^\/api\/v1\/agent\/tasks\/[A-Za-z0-9]{12}$/);
  assert.ok(task.startsWith(`${annotationUrl}/api/v1/agent/tasks/`));
  const { submission } = await json(task);
  await json(task, { round: 1, action: "progress", requestId: "p1", progress: "Checking layout" });
  assert.equal((await root.delivery()).task.status, "running");
  assert.equal(submission.id, first.id);
  const file = `/attachments/${submission.attachments[0].hash}`;
  assert.equal((await json(task + file)).base64, "YQ==");
  await json(`${task}/attachments/${"0".repeat(64)}`, undefined, 404);
  const reply = { action: "reply", round: 1, requestId: "comment", feedbackId: "b", body: "Checking" };
  await json(task, { ...reply, feedbackId: "other" }, 400);
  await json(task, reply);
  await json(task, reply);
  const report = { action: "report", round: 1, requestId: "final", summary: "Verified",
    replies: submission.feedback.map(({ id }) => ({ feedbackId: id, body: "Updated" })) };
  await json(task, { ...report, replies: report.replies.slice(1) }, 400);
  const review = await json(task, report);
  assert.equal(review.status, "review");
  assert.deepEqual(await json(task, report), review);
  await json(task, { ...report, summary: "Changed" }, 409);
  await json(task, { action: "blocked", progress: "late", round: 1, requestId: "late" }, 409);
  assert.equal((await root.delivery()).replies.length, 3);
  await save({ enabled: false });
  const paused = await root.agentTaskDecision({ round: 1, action: "continue", note: "Check mobile" });
  assert.ok(paused.task.paused);
  await json(task, undefined, 404);
  await save({ bindings: [{ ...config.bindings[0], workingDirectory: "/private/work/project/apps/orders" }] });
  assert.ok((await root.delivery()).task.paused);
  await save({});
  await until(() => messages.some(message => message.payload.text.includes("第 2 轮")));
  const secondRoundPrompt = messages.find(message => message.payload.text.includes("第 2 轮"))?.payload.text;
  assert.match(secondRoundPrompt, /<task_context>/);
  assert.match(secondRoundPrompt, /第 2 轮/);
  assert.match(secondRoundPrompt, /<user_followup>\nCheck mobile\n<\/user_followup>/);
  assert.match(secondRoundPrompt, /submission\.markdown/);
  assert.match(secondRoundPrompt, /feedback\.id/);
  assert.match(secondRoundPrompt, /\/api\/v1\/agent\/guides\/resolver\.md/);
  assert.doesNotMatch(secondRoundPrompt, /当前项目共|Annotation All v1|重复通知/);
  assert.equal(secondRoundPrompt.length < 3000, true);
  const secondTaskUrl = secondRoundPrompt.match(/https?:\/\/[^/\s]+\/api\/v1\/agent\/tasks\/[A-Za-z0-9]{12}/)[0];
  assert.equal((await json(secondTaskUrl)).task.note, "Check mobile");
  await json(secondTaskUrl, { ...report, round: 2 });
  await assert.rejects(root.agentTaskDecision({ round: 1, action: "resolve" }), { code: "TASK_STATE_CONFLICT" });
  assert.equal((await root.agentTaskDecision({ round: 2, action: "resolve" })).task.status, "resolved");

  const replicaId = "replica00001";
  await library.reserveRootNumbers(replicaId);
  const change = { replicaId, latestPage: "101", roots: [{ rootId: "101", stamp: "v2", resource: { kind: "page-feedback", data: {
    title: "Orders", url: "http://127.0.0.1:4000", viewport: { width: 1, height: 1 }, appinfo: { schemaVersion: 1, appId: "com.example.orders", displayName: "Orders" },
  }, relations: [{ kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "From page", feedbackId: "page-note" } } }] } }],
    submission: { id: "submission02", rootId: "101", stamp: "v2", appinfo: { schemaVersion: 1, appId: "com.example.orders", displayName: "Orders" }, ...sharing } };
  await library.applyReplicaChange(change);
  await until(() => messages.length === 3);
  await json(link(2) + file, undefined, 404);
  assert.equal(creations, 1);
  assert.equal((await json(`${api}/stats`)).counts.resolved, 1);

  // Unbound submissions create unbound tasks, surface in overview.discoveredApps, and can be dispatched after binding.
  const before = (await json(`${api}/stats`)).total;
  const anonymous = await library.publish({ kind: "page-feedback", data: { title: "Anonymous", url: "http://localhost:5000", viewport: {}, appinfo: null },
    relations: [{ kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "No appinfo" } } }] });
  assert.equal((await anonymous.submit(sharing)).task.status, "unbound");
  const unknown = await library.publish({ kind: "page-feedback", data: { title: "Unbound", url: "http://localhost:5001", viewport: {},
    appinfo: { schemaVersion: 1, appId: "com.example.unknown", displayName: "Unknown" } },
    relations: [{ kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "Keep the feedback" } } }] });
  assert.equal((await unknown.submit(sharing)).task.status, "unbound");
  assert.equal((await json(`${api}/stats`)).total, before + 2);

  const overview = await json(`${api}/overview`);
  assert.equal(overview.serverUrl, annotationUrl);
  assert.equal(overview.config.paired, true);
  assert.equal(overview.stats.counts.unbound, 2);
  assert.equal(overview.bindings.length, 1);
  assert.equal(overview.discoveredApps.length, 1);
  assert.equal(overview.discoveredApps[0].appId, "com.example.unknown");
  assert.equal(overview.discoveredApps[0].submissions, 1);

  await assert.rejects(unknown.agentTaskDecision({ round: 1, action: "dispatch" }), { code: "APP_NOT_BOUND" });
  const unknownBinding = { ...config.bindings[0], appId: "com.example.unknown", displayName: "Unknown" };
  await json(`${api}/bindings`, { bindings: [...config.bindings, unknownBinding] }, 200, "PUT");
  const dispatchedUnknown = await unknown.agentTaskDecision({ round: 1, action: "dispatch" });
  assert.equal(dispatchedUnknown.task.status, "queued");
  await until(() => messages.length === 4);
  assert.equal((await unknown.delivery()).task.status, "dispatched");

  // Re-pairing updates the connection token without invalidating existing task routes.
  await save({ enabled: false });
  const subproject = { ...config.bindings[0], projectId: "orders", workingDirectory: "/private/work/project/apps/orders" };
  await json(`${api}/bindings`, { bindings: [...config.bindings, unknownBinding, subproject] }, 200, "PUT");
  const monorepo = await library.publish({ kind: "page-feedback", data: { title: "Subproject", url: "http://localhost:54321", viewport: {},
    appinfo: { schemaVersion: 1, appId: subproject.appId, projectId: "orders", displayName: "Orders child" } },
    relations: [{ kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "Child layout" } } }] });
  await monorepo.submit(sharing);
  assert.equal((await monorepo.delivery()).task.paused, true);
  const relinked = await json(`${api}/pair`, { link: `${url}/auth/connect/repair` });
  await json(`${api}/config`, { pairId: relinked.pairId, enabled: true, annotationUrl }, 200, "PUT");
  await until(() => messages.length === 5);
  assert.equal(activeToken, "repaired-session");
  assert.equal(session.location.directory, subproject.workingDirectory);
  const frozen = await json(link(4));
  assert.equal(frozen.submission.appinfo.projectId, "orders");
  await json(`${api}/bindings`, { bindings: config.bindings }, 200, "PUT");
  assert.deepEqual((await json(link(4))).task.destination, frozen.task.destination);
});
