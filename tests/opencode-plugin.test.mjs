import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { createLibraryServer } from "../server/index.mjs";
import { connectLibrary } from "../extension/application/library-client.js";
import { httpLibraryTransport } from "../extension/infrastructure/server-library.js";
import { AnnotationTaskClient } from "../opencode-plugin/client.js";
import plugin from "../opencode-plugin/index.js";

const close = server => new Promise(resolve => server.close(resolve));
const bind = server => new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`)));

async function json(url, body, status = 200, method = body ? "POST" : "GET") {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const payload = await response.json();
  assert.equal(response.status, status, JSON.stringify(payload.error));
  return payload.value;
}

async function until(check) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return;
    await delay(50);
  }
  assert.fail("Timed out waiting for OpenCode task dispatch");
}

test("AnnotationTaskClient interacts with a real server task link and downloads attachments to disk", async t => {
  const downloadDir = await mkdtemp(join(tmpdir(), "annotation-plugin-"));
  const messages = [];
  let session;
  const mockOpenCode = createServer(async (request, response) => {
    const path = new URL(request.url, "http://example.test");
    const send = value => response.end(JSON.stringify(value));
    if (path.pathname === "/auth/connect/local") return send({ token: "local-token" });
    if (path.pathname === "/api/info") return send({ version: "2.5.1" });
    if (path.pathname === "/api/project") return send([{ id: "proj1", canonical: "/work/proj1", name: "Proj1" }]);
    if (path.pathname === "/api/agent") return send({ data: [{ id: "build", name: "Build", mode: "primary", hidden: false }] });
    if (request.method === "POST") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks));
      if (path.pathname === "/api/session") {
        session = { ...body, projectID: "proj1" };
        return send({ data: session });
      }
      if (path.pathname.startsWith(`/api/session/${session?.id}/prompt`)) {
        const item = { id: body.id, sessionID: session.id, type: "user", payload: { text: body.text } };
        messages.push(item);
        return send({ data: item });
      }
    }
    if (path.pathname === `/api/session/${session?.id}`) return send({ data: session });
    response.writeHead(404).end();
  });
  const server = createLibraryServer({ filename: ":memory:" });
  t.after(async () => {
    await Promise.all([close(server), close(mockOpenCode)]);
    await rm(downloadDir, { recursive: true, force: true });
  });

  const openCodeUrl = await bind(mockOpenCode);
  const annotationUrl = await bind(server);
  const api = `${annotationUrl}/api/v1/opencode`;
  const library = connectLibrary(httpLibraryTransport({ endpoint: `${annotationUrl}/api/v1/library` }));

  const paired = await json(`${api}/pair`, { link: `${openCodeUrl}/auth/connect/local` });
  const binding = {
    appId: "com.example.plugin",
    projectId: "",
    displayName: "Plugin App",
    openCodeProjectId: "proj1",
    workingDirectory: "/work/proj1",
    agentId: "build",
  };
  await json(`${api}/bindings`, { pairId: paired.pairId, bindings: [binding] }, 200, "PUT");
  await json(`${api}/config`, { paired: true, enabled: true, annotationUrl }, 200, "PUT");

  const root = await library.publish({
    kind: "page-feedback",
    data: {
      title: "Checkout",
      url: "http://127.0.0.1:4000",
      viewport: { width: 1280, height: 800 },
      appinfo: { schemaVersion: 1, appId: "com.example.plugin", displayName: "Plugin App" },
    },
    relations: [
      { kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "Fix button", feedbackId: "fb-1" } } },
      { kind: "owns", localId: "2", resource: { kind: "file", data: { name: "trace.txt", mimeType: "text/plain", content: Buffer.from("hello-attachment").toString("base64") } } },
    ],
  });
  await root.submit({ images: true, react: false });
  await until(() => messages.length === 1);

  const taskUrl = messages[0].payload.text.match(/http:\/\/[^/\s]+\/api\/v1\/agent\/tasks\/[A-Za-z0-9]{12}/)?.[0];
  assert.ok(taskUrl);

  const client = new AnnotationTaskClient({ downloadRoot: downloadDir });

  // 1. getTask
  const fetched = await client.getTask(taskUrl);
  assert.equal(fetched.task.round, 1);
  assert.equal(fetched.submission.appinfo.appId, "com.example.plugin");
  assert.equal(fetched.submission.feedback.length, 1);
  assert.equal(fetched.submission.feedback[0].id, "fb-1");
  assert.equal(fetched.submission.attachments.length, 1);
  assert.match(fetched.submission.markdown, /\*\*App:\*\* Plugin App \(com\.example\.plugin\)/);
  assert.match(fetched.submission.markdown, /Fix button/);
  assert.deepEqual(fetched.protocol.requiredFeedbackIds, ["fb-1"]);
  assert.ok(fetched.protocol.guidesUrl.endsWith("/api/v1/agent/guides"));

  // 1b. Self-hosted guides API (zero global skill installation required)
  const guidesIndex = await json(`${annotationUrl}/api/v1/agent/guides`);
  assert.deepEqual(guidesIndex.guides.map(item => item.id), ["resolver", "operator", "visual-review", "onboarding", "page-api", "target-contract", "inspect"]);
  const resolverRaw = await fetch(`${annotationUrl}/api/v1/agent/guides/resolver.md`);
  assert.equal(resolverRaw.status, 200);
  assert.match(await resolverRaw.text(), /Feedback Resolver Skill/);
  const pageApiRaw = await fetch(`${annotationUrl}/api/v1/agent/guides/page-api.d.ts`);
  assert.equal(pageApiRaw.status, 200);
  assert.match(await pageApiRaw.text(), /setPaused/);

  // 1c. Dispatch prompt structure & external handoff pack
  assert.match(messages[0].payload.text, /<task_context>/);
  assert.match(messages[0].payload.text, /<workflow>/);
  assert.match(messages[0].payload.text, /<on_demand_guides>/);
  assert.match(messages[0].payload.text, /"feedbackId":"fb-1"/);
  const handoff = await json(`${annotationUrl}/api/v1/opencode/handoff/${fetched.submission.id}`);
  assert.equal(handoff.taskUrl, taskUrl);
  assert.match(handoff.prompt, /<feedback_markdown>/);
  assert.match(handoff.prompt, /Fix button/);
  assert.match(handoff.prompt, /\/api\/v1\/agent\/guides\/resolver\.md/);

  // 2. downloadAttachment
  const att = fetched.submission.attachments[0];
  const downloaded = await client.downloadAttachment(taskUrl, att.hash);
  assert.equal(downloaded.hash, att.hash);
  assert.equal(downloaded.name, "trace.txt");
  assert.equal(downloaded.size, "hello-attachment".length);
  assert.equal(await readFile(downloaded.path, "utf8"), "hello-attachment");

  // 3. reportProgress
  const running = await client.reportProgress(taskUrl, { round: 1, action: "progress", progress: "Reproducing issue", requestId: "prog-1" });
  assert.equal(running.status, "running");
  assert.equal(running.progress, "Reproducing issue");
  const idempotent = await client.reportProgress(taskUrl, { round: 1, action: "progress", progress: "Reproducing issue", requestId: "prog-1" });
  assert.deepEqual(idempotent, running);

  // 4. submitReport
  const reported = await client.submitReport(taskUrl, {
    round: 1,
    summary: "Fixed button alignment and verified",
    replies: [{ feedbackId: "fb-1", body: "Aligned button in header" }],
    requestId: "rep-1",
  });
  assert.equal(reported.status, "review");
  assert.equal(reported.summary, "Fixed button alignment and verified");
  const delivery = await root.delivery();
  assert.equal(delivery.task.status, "review");
  assert.equal(delivery.replies.length, 1);
  assert.equal(delivery.replies[0].body, "Aligned button in header");

  // 5. Input validation
  await assert.rejects(client.getTask("http://127.0.0.1:4400/wrong"), /Invalid Annotation All taskUrl/);
  await assert.rejects(client.downloadAttachment(taskUrl, "not-a-hash"), /Invalid attachment hash/);
  await assert.rejects(client.reportProgress(taskUrl, { round: 0, action: "progress", progress: "x" }), /round must be a positive integer/);
  await assert.rejects(client.reportProgress(taskUrl, { round: 1, action: "invalid", progress: "x" }), /action must be/);
  await assert.rejects(client.submitReport(taskUrl, { round: 1, summary: "ok", replies: [] }), /replies must be a non-empty array/);

  // 6. Plugin tool registration & execution
  assert.equal(plugin.id, "annotation-all");
  const namespaces = [];
  const tools = new Map();
  await plugin.setup({
    tool: {
      async transform(fn) {
        fn({
          namespace: ns => namespaces.push(ns),
          add: spec => tools.set(spec.name, spec),
        });
      },
    },
  });
  assert.equal(namespaces.length, 1);
  assert.equal(namespaces[0].name, "annotation");
  assert.deepEqual([...tools.keys()].sort(), [
    "annotation_download_attachment",
    "annotation_get_task",
    "annotation_report_progress",
    "annotation_submit_report",
    "annotation_upload_artifact",
  ]);
  for (const spec of tools.values()) {
    assert.deepEqual(spec.options, { namespace: "annotation", codemode: false });
  }
  const toolOutput = await tools.get("annotation_get_task").execute({ taskUrl });
  assert.equal(toolOutput.content[0].type, "text");
  const parsed = JSON.parse(toolOutput.content[0].text);
  assert.equal(parsed.task.status, "review");
  assert.equal(parsed.submission.id, delivery.id);
});

test("external agent handoff closes the loop for an unbound submission without OpenCode pairing", async t => {
  const server = createLibraryServer({ filename: ":memory:" });
  t.after(() => close(server));
  const annotationUrl = await bind(server);
  const library = connectLibrary(httpLibraryTransport({ endpoint: `${annotationUrl}/api/v1/library` }));
  const root = await library.publish({
    kind: "page-feedback",
    data: {
      title: "Landing",
      url: "http://127.0.0.1:4000/landing",
      viewport: { width: 1440, height: 900 },
      appinfo: { schemaVersion: 1, appId: "com.example.external", displayName: "External App" },
    },
    relations: [
      { kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "Fix contrast", feedbackId: "ext-1" } } },
    ],
  });
  const submitted = await root.submit({ images: true, react: false });
  assert.equal(submitted.task.status, "unbound");

  const handoff = await json(`${annotationUrl}/api/v1/opencode/handoff/${submitted.id}`);
  assert.match(handoff.prompt, /<feedback_markdown>/);
  assert.match(handoff.prompt, /Fix contrast/);
  assert.match(handoff.prompt, /"feedbackId":"ext-1"/);

  const client = new AnnotationTaskClient();
  const running = await client.reportProgress(handoff.taskUrl, {
    round: 1,
    action: "progress",
    progress: "External Claude Code agent investigating contrast",
    requestId: "ext-p1",
  });
  assert.equal(running.status, "running");

  const reviewed = await client.submitReport(handoff.taskUrl, {
    round: 1,
    summary: "Raised button contrast to 7.2:1 and verified in browser",
    replies: [{ feedbackId: "ext-1", body: "Updated token contrast and checked dark/light themes" }],
    requestId: "ext-r1",
  });
  assert.equal(reviewed.status, "review");

  const resolved = await root.agentTaskDecision({ round: 1, action: "resolve" });
  assert.equal(resolved.task.status, "resolved");
  assert.equal(resolved.replies.length, 1);
});

test("agent verification artifacts upload, dedupe, serve safely and reset_session creates a fresh OpenCode host session", async t => {
  const workDir = await mkdtemp(join(tmpdir(), "annotation-artifact-"));
  const pngPath = join(workDir, "after-fix.png");
  const tinyPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2f0AAAAASUVORK5CYII=", "base64");
  const { writeFile } = await import("node:fs/promises");
  await writeFile(pngPath, tinyPng);

  const sessions = [];
  const prompts = [];
  const mockOpenCode = createServer(async (request, response) => {
    const path = new URL(request.url, "http://example.test");
    const send = value => response.end(JSON.stringify(value));
    if (path.pathname === "/auth/connect/local") return send({ token: "tok" });
    if (path.pathname === "/api/info") return send({ version: "2.5.1" });
    if (path.pathname === "/api/project") return send([
      { id: "p1-legacy", canonical: "/work/p1", name: "P1", time: { active: 100 } },
      { id: "p1", canonical: "/work/p1", name: "P1", vcs: "git", time: { active: 200 } },
    ]);
    if (path.pathname === "/api/agent") return send({ data: [{ id: "build", name: "Build", mode: "primary", hidden: false }] });
    if (request.method === "POST") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks));
      if (path.pathname === "/api/session") {
        const created = { ...body, projectID: "p1" };
        sessions.push(created);
        return send({ data: created });
      }
      if (path.pathname.endsWith("/prompt")) {
        const sid = path.pathname.split("/")[3];
        const item = { id: body.id, sessionID: sid, type: "user", payload: { text: body.text } };
        prompts.push(item);
        return send({ data: item });
      }
    }
    const existing = sessions.find(s => path.pathname === `/api/session/${s.id}`);
    if (existing) return send({ data: existing });
    response.writeHead(404).end();
  });
  const server = createLibraryServer({ filename: ":memory:" });
  t.after(async () => {
    await Promise.all([close(server), close(mockOpenCode)]);
    await rm(workDir, { recursive: true, force: true });
  });
  const openCodeUrl = await bind(mockOpenCode);
  const annotationUrl = await bind(server);
  const api = `${annotationUrl}/api/v1/opencode`;
  const library = connectLibrary(httpLibraryTransport({ endpoint: `${annotationUrl}/api/v1/library` }));

  const paired = await json(`${api}/pair`, { link: `${openCodeUrl}/auth/connect/local` });
  await json(`${api}/bindings`, {
    pairId: paired.pairId,
    bindings: [{ appId: "com.example.art", projectId: "", displayName: "Art App", openCodeProjectId: "p1", workingDirectory: "/work/p1", agentId: "build" }],
  }, 200, "PUT");
  await json(`${api}/config`, { paired: true, enabled: true, annotationUrl }, 200, "PUT");

  const root = await library.publish({
    kind: "page-feedback",
    data: {
      title: "Header",
      url: "http://127.0.0.1:4000",
      viewport: { width: 1280, height: 800 },
      appinfo: { schemaVersion: 1, appId: "com.example.art", displayName: "Art App" },
    },
    relations: [{ kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "Fix header spacing", feedbackId: "art-1" } } }],
  });
  await root.submit({ images: true, react: false });
  await until(() => prompts.length === 1);
  const taskUrl1 = prompts[0].payload.text.match(/http:\/\/[^/\s]+\/api\/v1\/agent\/tasks\/[A-Za-z0-9]{12}/)[0];

  const client = new AnnotationTaskClient();
  const uploaded = await client.uploadArtifact(taskUrl1, {
    round: 1,
    filePath: pngPath,
    caption: "Header spacing fixed",
    feedbackId: "art-1",
    requestId: "up-1",
  });
  assert.equal(uploaded.mimeType, "image/png");
  assert.equal(uploaded.feedbackId, "art-1");
  // Idempotent replay returns identical artifact
  assert.deepEqual(await client.uploadArtifact(taskUrl1, {
    round: 1, filePath: pngPath, caption: "Header spacing fixed", feedbackId: "art-1", requestId: "up-1",
  }), uploaded);

  // Serve artifact bytes with nosniff
  const blobResp = await fetch(`${annotationUrl}${uploaded.url}`);
  assert.equal(blobResp.status, 200);
  assert.equal(blobResp.headers.get("content-type"), "image/png");
  assert.equal(blobResp.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await blobResp.arrayBuffer()), tinyPng);

  // Delivery receipt surfaces artifacts
  const delivery = await root.delivery();
  assert.equal(delivery.artifacts.length, 1);
  assert.equal(delivery.artifacts[0].caption, "Header spacing fixed");

  // Verify inspect.js helper is served cleanly
  const inspectResp = await fetch(`${annotationUrl}/api/v1/agent/guides/inspect.js`);
  assert.equal(inspectResp.status, 200);
  assert.match(inspectResp.headers.get("content-type") || "", /text\/javascript/);
  assert.match(await inspectResp.text(), /AnnotationAgentInspect/);

  // Verify Agent Submission Intake (extension-free channel) preserves React component & diagnostic trees and auto-dispatches
  const intakeReceipt = await json(`${annotationUrl}/api/v1/agent/submissions`, {
    url: "http://192.168.10.4:8765/",
    title: "ximages Studio 视觉审查",
    viewport: { width: 1440, height: 900 },
    appinfo: { schemaVersion: 1, appId: "com.example.art", displayName: "Art App" },
    annotations: [
      {
        title: "窄屏布局失效",
        priority: "high",
        body: "390px 视口下侧边栏未折叠，挤占画布。",
        target: {
          selector: "aside.sidebar",
          tag: "ASIDE",
          textExcerpt: "页面目录",
          component: {
            name: "StudioSidebar",
            source: "src/components/StudioSidebar.tsx:42:5",
            componentPath: ["App", "StudioWorkspace", "StudioSidebar"],
          },
          diagnostic: {
            version: 1,
            capturedAt: new Date().toISOString(),
            scope: "target-and-ancestors",
            targetId: 1,
            truncated: false,
            omittedNodeIds: [],
            nodes: [{ id: 1, tag: 0, name: "StudioSidebar", source: "src/components/StudioSidebar.tsx:42:5" }],
          },
        },
        imageIndex: 0,
      },
    ],
    images: [{ name: "narrow.png", mimeType: "image/png", base64: tinyPng.toString("base64") }],
  });
  assert.ok(intakeReceipt.rootId);
  assert.ok(intakeReceipt.submissionId);
  assert.equal(intakeReceipt.task?.status, "queued");
  await until(() => prompts.length === 2);
  assert.match(prompts[1].payload.text, /com\.example\.art/);
  const intakeTaskUrl = prompts[1].payload.text.match(/http:\/\/[^/\s]+\/api\/v1\/agent\/tasks\/[A-Za-z0-9]{12}/)[0];
  const intakeSnapshot = await json(intakeTaskUrl);
  assert.match(intakeSnapshot.submission.markdown, /App › StudioWorkspace › StudioSidebar/);
  assert.match(intakeSnapshot.submission.markdown, /StudioSidebar\.tsx:42:5/);
  const intakeDom = intakeSnapshot.submission.resources.find((r) => r.kind === "dom-element");
  assert.equal(intakeDom?.data?.diagnostic?.version, 1);

  const promptCheck = await json(`${annotationUrl}/api/v1/agent/review-prompt?url=http%3A%2F%2F192.168.10.4%3A8765%2F`);
  assert.match(promptCheck.prompt, /\/api\/v1\/agent\/submissions/);
  assert.match(promptCheck.prompt, /inspect\.js/);

  // reset_session creates a brand-new OpenCode host session without inflating human review round
  const resetDelivery = await root.agentTaskDecision({ round: 1, action: "reset_session" });
  assert.equal(resetDelivery.task.round, 1);
  await until(() => prompts.length === 3);
  assert.equal(sessions.length, 2);
  assert.notEqual(sessions[0].id, sessions[1].id);
});

test("CLI doctor, init, guides and review run cleanly against a live server", async t => {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const execFileAsync = promisify(execFile);
  const server = createLibraryServer({ filename: ":memory:" });
  t.after(() => close(server));
  const annotationUrl = await bind(server);

  const initOut = await execFileAsync(process.execPath, ["bin/annotation-all.mjs", "init", "--app-id", "com.demo.cli", "--name", "Demo CLI"]);
  assert.match(initOut.stdout, /com\.demo\.cli/);

  const doctorOut = await execFileAsync(process.execPath, ["bin/annotation-all.mjs", "doctor", "--url", annotationUrl]);
  assert.match(doctorOut.stdout, /\[OK\] 控制中心服务/);
  assert.match(doctorOut.stdout, /\[OK\] 自托管 Agent 指南/);

  const mockOpenCode = createServer((request, response) => {
    const path = new URL(request.url, "http://example.test");
    const send = (value) => response.end(JSON.stringify(value));
    if (path.pathname === "/auth/connect/local") return send({ token: "doctor-token" });
    if (path.pathname === "/api/info") return send({ version: "2.5.1" });
    if (path.pathname === "/api/project") return send([{ id: "project", canonical: "/remote/work/project", name: "Project" }]);
    if (path.pathname === "/api/agent") return send({ data: [{ id: "build", name: "Build", mode: "primary", hidden: false }] });
    response.writeHead(404).end();
  });
  t.after(() => close(mockOpenCode));
  const remoteUrl = await bind(mockOpenCode);
  const paired = await json(`${annotationUrl}/api/v1/opencode/pair`, { link: `${remoteUrl}/auth/connect/local` });
  await json(`${annotationUrl}/api/v1/opencode/config`, { pairId: paired.pairId, enabled: false }, 200, "PUT");
  const remoteBinding = {
    appId: "com.demo.remote",
    displayName: "Remote Demo",
    openCodeProjectId: "project",
    workingDirectory: "/remote/work/project",
    agentId: "build",
  };
  await json(`${annotationUrl}/api/v1/opencode/bindings`, { bindings: [remoteBinding] }, 200, "PUT");
  const remoteDoctorOut = await execFileAsync(process.execPath, ["bin/annotation-all.mjs", "doctor", "--url", annotationUrl]);
  assert.match(remoteDoctorOut.stdout, /\[OK\] 应用路由绑定: 1 个已绑定应用由远程 OpenCode 主机管理/);

  const guidesOut = await execFileAsync(process.execPath, ["bin/annotation-all.mjs", "guides", "--url", annotationUrl, "target-contract"]);
  assert.match(guidesOut.stdout, /TargetAdapter/);

  const reviewOut = await execFileAsync(process.execPath, [
    "bin/annotation-all.mjs", "review", "http://192.168.10.4:8765/", "--focus", "窄屏体验", "--url", annotationUrl,
  ]);
  assert.match(reviewOut.stdout, /http:\/\/192\.168\.10\.4:8765\//);
  assert.match(reviewOut.stdout, /窄屏体验/);
  assert.match(reviewOut.stdout, /inspect\.js/);
});

test("multiple OpenCode engines route distinct apps independently and review-prompt API generates self-contained prompt", async t => {
  const promptsA = [];
  const promptsB = [];
  const makeMock = (prompts, projectId, dir) => {
    let session;
    return createServer(async (request, response) => {
      const path = new URL(request.url, "http://example.test");
      const send = value => response.end(JSON.stringify(value));
      if (path.pathname === "/auth/connect/pair") return send({ token: `tok-${projectId}` });
      if (path.pathname === "/api/info") return send({ version: "2.5.1" });
      if (path.pathname === "/api/project") return send([{ id: projectId, canonical: dir, name: projectId }]);
      if (path.pathname === "/api/agent") return send({ data: [{ id: "build", name: "Build", mode: "primary", hidden: false }] });
      if (request.method === "POST") {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const body = JSON.parse(Buffer.concat(chunks));
        if (path.pathname === "/api/session") {
          session = { ...body, projectID: projectId };
          return send({ data: session });
        }
        if (path.pathname.endsWith("/prompt")) {
          const item = { id: body.id, sessionID: session.id, type: "user", payload: { text: body.text } };
          prompts.push(item);
          return send({ data: item });
        }
      }
      if (session && path.pathname === `/api/session/${session.id}`) return send({ data: session });
      response.writeHead(404).end();
    });
  };
  const mockA = makeMock(promptsA, "projA", "/work/a");
  const mockB = makeMock(promptsB, "projB", "/work/b");
  const server = createLibraryServer({ filename: ":memory:" });
  t.after(() => Promise.all([close(server), close(mockA), close(mockB)]));
  const [urlA, urlB, annotationUrl] = await Promise.all([bind(mockA), bind(mockB), bind(server)]);
  const api = `${annotationUrl}/api/v1/opencode`;
  const library = connectLibrary(httpLibraryTransport({ endpoint: `${annotationUrl}/api/v1/library` }));

  const pairA = await json(`${api}/pair`, { link: `${urlA}/auth/connect/pair` });
  const cfgA = await json(`${api}/engines`, { pairId: pairA.pairId, name: "Engine A" });
  const pairB = await json(`${api}/pair`, { link: `${urlB}/auth/connect/pair` });
  const cfgB = await json(`${api}/engines`, { pairId: pairB.pairId, name: "Engine B" });
  assert.equal(cfgB.engines.length, 2);
  const [engA, engB] = cfgB.engines;

  await json(`${api}/bindings`, {
    bindings: [
      { appId: "com.demo.a", projectId: "", displayName: "App A", engineId: engA.id, openCodeProjectId: "projA", workingDirectory: "/work/a", agentId: "build" },
      { appId: "com.demo.b", projectId: "", displayName: "App B", engineId: engB.id, openCodeProjectId: "projB", workingDirectory: "/work/b", agentId: "build" },
    ],
  }, 200, "PUT");
  await json(`${api}/config`, { paired: true, enabled: true, annotationUrl }, 200, "PUT");

  const rootA = await library.publish({
    kind: "page-feedback",
    data: { title: "A", url: "http://127.0.0.1:4100", viewport: { width: 1280, height: 800 }, appinfo: { schemaVersion: 1, appId: "com.demo.a", displayName: "App A" } },
    relations: [{ kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "Issue A", feedbackId: "a-1" } } }],
  });
  const rootB = await library.publish({
    kind: "page-feedback",
    data: { title: "B", url: "http://127.0.0.1:4200", viewport: { width: 1280, height: 800 }, appinfo: { schemaVersion: 1, appId: "com.demo.b", displayName: "App B" } },
    relations: [{ kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "Issue B", feedbackId: "b-1" } } }],
  });
  await rootA.submit({ images: false, react: false });
  await rootB.submit({ images: false, react: false });
  await until(() => promptsA.length === 1 && promptsB.length === 1);
  assert.match(promptsA[0].payload.text, /com\.demo\.a/);
  assert.match(promptsB[0].payload.text, /com\.demo\.b/);

  // Review prompt API
  const review = await json(`${annotationUrl}/api/v1/agent/review-prompt?url=${encodeURIComponent("http://192.168.10.4:5173")}&focus=${encodeURIComponent("检查表单间距")}`);
  assert.match(review.prompt, /http:\/\/192\.168\.10\.4:5173/);
  assert.match(review.prompt, /检查表单间距/);
  assert.match(review.prompt, /\/api\/v1\/agent\/guides\/visual-review\.md/);
  assert.match(review.prompt, /window\.annotation\.images\.capture\(\)/);
  assert.match(review.prompt, /window\.annotation\.session\.submit\(\)/);
});

test("CLI backup and gc maintain SQLite health, and OpenCodeClient.probe rejects unsupported versions", async t => {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const { existsSync } = await import("node:fs");
  const { OpenCodeClient } = await import("../server/opencode.mjs");
  const execFileAsync = promisify(execFile);

  const workDir = await mkdtemp(join(tmpdir(), "annotation-ops-"));
  const dbPath = join(workDir, "live.sqlite");
  const backupPath = join(workDir, "backups/snap.sqlite");
  const server = createLibraryServer({ filename: dbPath });
  const legacyOpenCode = createServer((req, res) => {
    if (req.url === "/api/info") return res.end(JSON.stringify({ version: "1.9.0" }));
    if (req.url === "/api/project") return res.end(JSON.stringify([]));
    res.writeHead(404).end();
  });
  t.after(async () => {
    await Promise.all([close(server), close(legacyOpenCode)]);
    await rm(workDir, { recursive: true, force: true });
  });
  const [annotationUrl, legacyUrl] = await Promise.all([bind(server), bind(legacyOpenCode)]);
  const port = new URL(annotationUrl).port;

  // localhost hostname is accepted by the server
  const localhostResp = await fetch(`http://localhost:${port}/api/v1/agent/guides`);
  assert.equal(localhostResp.status, 200);

  const library = connectLibrary(httpLibraryTransport({ endpoint: `${annotationUrl}/api/v1/library` }));
  await library.publish({
    kind: "page-feedback",
    data: { title: "Ops", url: "http://127.0.0.1:4000", viewport: { width: 1280, height: 800 } },
    relations: [{ kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "Check backup" } } }],
  });

  const backupOut = await execFileAsync(process.execPath, ["bin/annotation-all.mjs", "backup", "--db", dbPath, "--out", backupPath]);
  assert.match(backupOut.stdout, /热备份完成/);
  assert.equal(existsSync(backupPath), true);

  const gcOut = await execFileAsync(process.execPath, ["bin/annotation-all.mjs", "gc", "--db", dbPath]);
  assert.match(gcOut.stdout, /清理完成/);

  const legacyClient = new OpenCodeClient({ baseUrl: legacyUrl, token: "t" });
  await assert.rejects(() => legacyClient.probe(), { code: "OPENCODE_UNSUPPORTED_VERSION" });

  // CLI submit (extension-free one-shot feedback intake with screenshot)
  const shotPath = join(workDir, "cli-shot.png");
  const tinyPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2f0AAAAASUVORK5CYII=", "base64");
  const { writeFile } = await import("node:fs/promises");
  await writeFile(shotPath, tinyPng);
  const submitOut = await execFileAsync(process.execPath, [
    "bin/annotation-all.mjs", "submit",
    "--url", annotationUrl,
    "--target", "http://127.0.0.1:5173/orders",
    "--title", "按钮对齐",
    "--comment", "主操作按钮与次按钮基线未对齐",
    "--selector", "button.primary",
    "--screenshot", shotPath,
    "--app-id", "com.demo.cli",
    "--name", "Demo CLI",
  ]);
  const submitted = JSON.parse(submitOut.stdout);
  assert.ok(submitted.rootId);
  assert.ok(submitted.submissionId);
  assert.equal(submitted.task?.status, "unbound");

  // Per-feedback item decision (resolve_item / reopen_item)
  const handoff = await json(`${annotationUrl}/api/v1/opencode/handoff/${submitted.submissionId}`);
  const snap = await json(handoff.taskUrl);
  const fbId = snap.submission.feedback[0].id;
  await json(handoff.taskUrl, {
    round: 1, action: "report", requestId: "rep-item", summary: "Done",
    replies: [{ feedbackId: fbId, body: "Fixed alignment" }],
  });
  const rootObj = await library.resource({ rootId: submitted.rootId, localPath: [] }).open();
  const itemResolved = await rootObj.agentTaskDecision({ round: 1, action: "resolve_item", feedbackId: fbId });
  assert.equal(itemResolved.task.itemDecisions[fbId], "resolved");
  const itemReopened = await rootObj.agentTaskDecision({ round: 1, action: "reopen_item", feedbackId: fbId });
  assert.equal(itemReopened.task.itemDecisions[fbId], "open");
});
