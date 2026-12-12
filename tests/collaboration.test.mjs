import assert from "node:assert/strict";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { createLibraryServer } from "../server/index.mjs";
import { Submission } from "../server/collaboration.mjs";

async function listen(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

function shutdown(server) {
  server.closeAllConnections();
  return new Promise((resolve) => server.close(resolve));
}

test("replica commits submission, receipt, and one replayable SSE/webhook event", async (t) => {
  const deliveries = [];
  const webhook = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    deliveries.push({ key: request.headers["idempotency-key"], event: JSON.parse(Buffer.concat(chunks)) });
    response.writeHead(deliveries.length === 1 ? 503 : 204).end();
  });
  const webhookURL = await listen(webhook);
  const server = createLibraryServer({ filename: ":memory:", token: "agent-test-secret", webhook: webhookURL });
  const origin = await listen(server);
  t.after(async () => { await shutdown(server); await shutdown(webhook); });
  const call = (operation, args, key) => fetch(`${origin}/api/v1/library`, {
    method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify({ operation, args }),
  });
  const replicaId = "replica00001";
  const reserved = await call("reserveRootNumbers", [replicaId], "reserve");
  assert.equal(reserved.status, 200);
  const rootId = "100";
  const resource = { kind: "annotation", data: { body: "Original", feedbackId: "feedback-1" }, relations: [{ kind: "owns", localId: "1",
    resource: { kind: "file", data: { name: "react-inspection-1.json", mimeType: "application/json", content: "e30=", purpose: "react-inspection" } } }] };
  const submission = { id: "submission01", rootId, stamp: "version-1", react: false, images: false };
  const roots = [{ rootId, stamp: submission.stamp, resource }];
  const commit = () => call("applyReplicaChange", [{ replicaId, roots, latestPage: rootId, submission }], "send-1");
  assert.equal((await commit()).status, 200);
  assert.equal((await commit()).status, 200);
  assert.equal((await fetch(`${origin}/api/v1/events`)).status, 401);
  const controller = new AbortController();
  t.after(() => controller.abort());
  const authorization = "Bearer agent-test-secret";
  const stream = await fetch(`${origin}/api/v1/events`, { headers: { Authorization: authorization, "Last-Event-ID": "0" }, signal: controller.signal });
  const reader = stream.body.getReader();
  let received = "";
  while (!received.includes("event: submission.created")) {
    const { value, done } = await reader.read();
    assert.equal(done, false);
    received += Buffer.from(value).toString();
  }
  await reader.cancel();
  const event = JSON.parse(received.match(/^data: (.+)$/m)[1]);
  assert.equal(event.id, submission.id);
  const rpc = async (name, args) => (await (await fetch(`${origin}/mcp`, { method: "POST",
    headers: { Authorization: authorization, "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1,
      method: "tools/call", params: { name, arguments: args } }) })).json()).result;
  const get = async () => JSON.parse((await rpc("get_submission", { id: submission.id })).content[0].text);
  const state = await get();
  assert.deepEqual(state.attachments, []);
  assert.equal(state.resources.length, 1);
  const edited = await call("applyReplicaChange", [{ replicaId, roots: [{ rootId, base: submission.stamp, stamp: "version-2",
    resource: { ...resource, data: { ...resource.data, body: "Edited later" } } }] }], "edit-1");
  assert.equal(edited.status, 200);
  assert.equal((await get()).resources[0].data.body, "Original");
  assert.equal((await rpc("reply_to_feedback", { id: submission.id, stamp: "version-2", feedbackId: "feedback-1", requestId: "r1", body: "Reply" })).isError, true);
  for (let step = 0; step < 6 && deliveries.length < 2; step++) await delay(500);
  assert.deepEqual(deliveries, [{ key: String(event.sequence), event }, { key: String(event.sequence), event }]);
});

test("non-diagnostic user file attachments follow images sharing flag", () => {
  const root = {
    kind: "annotation",
    data: { body: "With user file", feedbackId: "feedback-file" },
    relations: [
      { kind: "owns", localId: "1", resource: { kind: "file", data: { name: "notes.txt", mimeType: "text/plain", content: "aGVsbG8=" }, relations: [] } },
      { kind: "owns", localId: "2", resource: { kind: "file", data: { name: "react-inspection-1.json", mimeType: "application/json", content: "e30=", purpose: "react-inspection" }, relations: [] } },
    ],
  };
  const storedWithImages = new Map();
  const withImages = Submission.publish(
    { id: "sub-with-files", rootId: "100", stamp: "v1", react: false, images: true },
    root,
    (hash, bytes) => storedWithImages.set(hash, bytes),
  );
  assert.equal(withImages.attachments.length, 1);
  assert.equal(withImages.attachments[0].name, "notes.txt");
  assert.equal(storedWithImages.size, 1);
  assert.equal(withImages.resources.length, 2);

  const storedWithoutImages = new Map();
  const withoutImages = Submission.publish(
    { id: "sub-no-files", rootId: "100", stamp: "v1", react: false, images: false },
    root,
    (hash, bytes) => storedWithoutImages.set(hash, bytes),
  );
  assert.deepEqual(withoutImages.attachments, []);
  assert.equal(storedWithoutImages.size, 0);
  assert.equal(withoutImages.resources.length, 1);
});
