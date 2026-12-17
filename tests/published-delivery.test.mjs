import assert from "node:assert/strict";
import test from "node:test";
import { connectLibrary } from "../extension/application/library-client.js";
import { httpLibraryTransport } from "../extension/infrastructure/server-library.js";
import { createLibraryServer } from "../server/index.mjs";
import { Submission } from "../server/submission.mjs";

async function fixture(t) {
  const server = createLibraryServer({ filename: ":memory:" });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const library = connectLibrary(httpLibraryTransport({ endpoint: `${origin}/api/v1/library` }));
  return { library, origin };
}

const sharing = { images: true, react: false };
const note = body => ({ kind: "annotation", data: { body }, relations: [] });
const owns = (localId, resource) => ({ kind: "owns", localId, resource });

test("published annotation preview matches Submission.publish, creates an unbound task, and enforces version conflicts", async t => {
  const { library } = await fixture(t);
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

  const rootRecord = (await library.replicaState()).roots.find(r => r.row.rootId === observed.address.rootId);
  const stored = new Map();
  const published = Submission.publish(
    { id: "sub_preview_01", rootId: observed.address.rootId, stamp: observed.snapshot.stamp, ...sharing },
    rootRecord.resource,
    (hash, bytes) => stored.set(hash, bytes),
  );
  assert.deepEqual(published.feedback, preview.feedback);
  assert.equal(published.markdown, preview.markdown);
  assert.doesNotMatch(JSON.stringify(published), /private reference|original|diagnostic|annotates/);
  assert.equal(published.attachments.length, 1);
  assert.equal(stored.get(published.attachments[0].hash).toString("base64"), "YWJj");

  const [first, second] = await Promise.all([observed.submit(sharing), observed.submit(sharing)]);
  assert.deepEqual(first, second);
  assert.equal(first.stamp, observed.snapshot.stamp);
  assert.deepEqual(first.replies, []);
  assert.equal(first.task.status, "unbound");
  assert.equal(first.task.round, 1);
  assert.deepEqual(await observed.delivery(), first);

  const rows = await library.search();
  const submittedRow = rows.find(row => row.address.rootId === observed.address.rootId);
  assert.equal(submittedRow.task.submissionId, first.id);
  assert.equal(submittedRow.task.status, "unbound");
  assert.equal(submittedRow.task.round, 1);
  assert.equal(submittedRow.task.replyCount, 0);

  await assert.rejects(observed.submit({ images: false, react: false }), { code: "VERSION_CONFLICT" });

  const opened = await observed.open();
  const edited = await opened.save({ ...opened.snapshot.resource, data: { body: "Changed" } });
  assert.equal(await edited.delivery(), null);
  assert.equal((await edited.open()).snapshot.replies, undefined);
  await assert.rejects(observed.previewSubmission(sharing), { code: "VERSION_CONFLICT" });
  await assert.rejects(observed.submit(sharing), { code: "VERSION_CONFLICT" });
  await assert.rejects(observed.delivery(), { code: "VERSION_CONFLICT" });

  const next = await edited.submit(sharing);
  assert.notEqual(next.id, first.id);
  assert.equal(next.task.status, "unbound");
});

test("page delivery creates unbound tasks per root and rejects non-feedback roots and children", async t => {
  const { library } = await fixture(t);
  const page = { kind: "page-feedback", data: { url: "https://example.org" }, relations: [
    owns("1", { kind: "annotation", data: { body: "First", feedbackId: "shared" } }),
    owns("2", note("Second")),
  ] };
  const root = await library.publish(page);
  const sibling = await library.publish(page);
  const child = await library.resource(root.address.child("1")).open();

  await assert.rejects(child.submit(sharing), { code: "INVALID_RESOURCE" });
  const text = await library.publish({ kind: "text", data: { text: "Other" } });
  await assert.rejects(text.previewSubmission(sharing), { code: "INVALID_RESOURCE" });
  await assert.rejects(root.submit({ images: false }), { code: "BAD_REQUEST" });

  const first = await root.submit(sharing);
  assert.equal(first.task.status, "unbound");
  assert.deepEqual(first.replies, []);
  const second = await sibling.submit(sharing);
  assert.notEqual(second.id, first.id);
  assert.equal(second.task.status, "unbound");
  assert.deepEqual(second.replies, []);
});
