import assert from "node:assert/strict";
import test from "node:test";
import { connectLibrary } from "../extension/application/library-client.js";
import { httpLibraryTransport } from "../extension/infrastructure/server-library.js";
import { createLibraryServer } from "../server/index.mjs";

async function fixture(t, token = "delivery-test") {
  const server = createLibraryServer({ filename: ":memory:", token });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const library = connectLibrary(httpLibraryTransport({ endpoint: `${origin}/api/v1/library` }));
  async function agent(name, args = {}) {
    const response = await fetch(`${origin}/mcp`, { method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
    const { result } = await response.json();
    assert.ok(!result.isError, result.content[0].text);
    return JSON.parse(result.content[0].text);
  }
  return { library, agent };
}

const sharing = { images: true, react: false };
const note = body => ({ kind: "annotation", data: { body }, relations: [] });
const owns = (localId, resource) => ({ kind: "owns", localId, resource });

test("published annotation preview matches the only MCP submission and replies stay on its version", async t => {
  const { library, agent } = await fixture(t);
  const external = await library.publish(note("private reference"));
  const observed = await library.publish({ ...note(`Review ${external.address.mention}`), relations: [
    { kind: "annotates", target: external.address },
    owns("1", { kind: "image", data: { name: "review.png", mimeType: "image/png", content: "YWJj",
      original: { mimeType: "image/png", content: "b3JpZ2luYWw=" } } }),
    owns("2", { kind: "dom-element", data: { url: "https://example.org", observed: { tag: "h1" },
      locators: [{ strategy: "css", value: "h1" }], diagnostic: { version: 1, nodes: [] } } }),
  ] });
  const preview = await observed.previewSubmission(sharing);
  assert.deepEqual(preview.attachments, [{ name: "review.png", size: 3 }]);
  assert.deepEqual((await observed.previewSubmission({ images: false, react: true })).attachments, []);
  assert.equal(await observed.delivery(), null);
  assert.deepEqual(await agent("list_submissions"), []);
  const [first, second] = await Promise.all([observed.submit(sharing), observed.submit(sharing)]);
  assert.deepEqual(first, second);
  assert.equal(first.stamp, observed.snapshot.stamp);
  assert.deepEqual(first.replies, []);
  assert.equal((await agent("list_submissions")).length, 1);
  await assert.rejects(observed.submit({ images: false, react: false }), { code: "VERSION_CONFLICT" });
  const { id, stamp } = first;
  const snapshot = await agent("get_submission", { id });
  assert.deepEqual(snapshot.feedback, preview.feedback);
  assert.equal(snapshot.markdown, preview.markdown);
  assert.doesNotMatch(JSON.stringify(snapshot), /private reference|original|diagnostic|annotates/);
  assert.equal((await agent("read_attachment", { id, hash: snapshot.attachments[0].hash })).base64, "YWJj");
  const reply = await agent("reply_to_feedback", { id, stamp, feedbackId: preview.feedback[0].id, body: "Fixed", requestId: "ack" });
  assert.deepEqual(await observed.delivery(), { ...first, replies: [reply] });
  const opened = await observed.open();
  assert.deepEqual(opened.snapshot.replies, [reply]);
  const edited = await opened.save({ ...opened.snapshot.resource, data: { body: "Changed" } });
  assert.equal(await edited.delivery(), null);
  assert.equal((await edited.open()).snapshot.replies, undefined);
  await assert.rejects(observed.previewSubmission(sharing), { code: "VERSION_CONFLICT" });
  await assert.rejects(observed.submit(sharing), { code: "VERSION_CONFLICT" });
  await assert.rejects(observed.delivery(), { code: "VERSION_CONFLICT" });
  assert.notEqual((await edited.submit(sharing)).id, id);
  assert.equal((await agent("get_submission", { id })).markdown, preview.markdown);
});

test("page delivery binds child replies to their submission and rejects non-feedback roots and children", async t => {
  const { library, agent } = await fixture(t);
  const page = { kind: "page-feedback", data: { url: "https://example.org" }, relations: [
    owns("1", { kind: "annotation", data: { body: "First", feedbackId: "shared" } }), owns("2", note("Second")),
  ] };
  const root = await library.publish(page);
  const sibling = await library.publish(page);
  const child = await library.resource(root.address.child("1")).open();
  await assert.rejects(child.submit(sharing), { code: "INVALID_RESOURCE" });
  const text = await library.publish({ kind: "text", data: { text: "Other" } });
  await assert.rejects(text.previewSubmission(sharing), { code: "INVALID_RESOURCE" });
  await assert.rejects(root.submit({ images: false }), { code: "BAD_REQUEST" });
  const { id, stamp } = await root.submit(sharing);
  const reply = await agent("reply_to_feedback", { id, stamp, feedbackId: "shared", requestId: "1", body: "Done" });
  assert.deepEqual((await root.open()).snapshot.children[0].replies, [reply]);
  assert.deepEqual((await child.open()).snapshot.replies, [reply]);
  assert.equal((await sibling.open()).snapshot.children[0].replies, undefined);
  assert.deepEqual((await sibling.submit(sharing)).replies, []);
});

test("a server without Agent configuration cannot acknowledge a new delivery", async t => {
  const { library } = await fixture(t, "");
  const observed = await library.publish(note("Ready"));
  await assert.rejects(observed.submit(sharing), { code: "AGENT_NOT_CONFIGURED", message: /ANNOTATION_AGENT_TOKEN/ });
  assert.equal(await observed.delivery(), null);
});
