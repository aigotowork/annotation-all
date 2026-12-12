import assert from "node:assert/strict";
import test from "node:test";
import { ReviewQueue } from "../ui/library/review-queue.js";

const page = { address: { rootId: "102", localPath: [] }, kind: "page-feedback", stamp: "p1" };
const note = { address: { rootId: "103", localPath: [] }, kind: "annotation", stamp: "n1" };
const file = { address: { rootId: "104", localPath: [] }, kind: "file", stamp: "f1" };
const child = { ...note, address: { rootId: "102", localPath: ["1"] }, stamp: page.stamp };

test("only feedback and standalone annotations participate, including with legacy file marks", () => {
  const queue = new ReviewQueue([["104", "f1"]]);
  const catalog = [page, file, note];
  assert.deepEqual(queue.rows(catalog, "all"), catalog);
  assert.deepEqual(queue.rows(catalog, "open"), [page, note]);
  assert.deepEqual(queue.rows(catalog, "done"), []);
  assert.equal(queue.toggle(file), queue);
  assert.equal(queue.toggle(child), queue);
  assert.equal(queue.toggle({ ...page, stamp: null }), queue);
});

test("saved editor marks round-trip, reopen on a new stamp, and can be undone", () => {
  const snapshot = { address: page.address, resource: { kind: page.kind }, stamp: page.stamp };
  const marked = new ReviewQueue().toggle(snapshot);
  const restored = new ReviewQueue(JSON.parse(JSON.stringify(marked)));
  assert.equal(restored.done(page), true);
  assert.equal(restored.done(child), false);
  assert.equal(restored.done({ ...page, stamp: "p2" }), false);
  assert.equal(restored.toggle(snapshot).done(page), false);
  assert.equal(restored.done(page), true);
});

test("a removed mark cursor advances in catalog order, skips files, and wraps", () => {
  const earlier = { ...note, address: { rootId: "101", localPath: [] } };
  const catalog = [earlier, page, file, note];
  const queue = new ReviewQueue().toggle(page);
  assert.equal(queue.context(catalog, "open", "102").next, note);
  assert.equal(queue.toggle(note).context(catalog, "open", "102").next, earlier);
  assert.deepEqual(queue.context([page, file], "open", "102"), { next: undefined, empty: true });
  assert.equal(queue.toggle(page).context(catalog, "open", "102"), null);
});

test("search and internal browsing preserve the exact reading address and distinguish prefix collisions", () => {
  const queue = new ReviewQueue();
  assert.equal(queue.context([page], "all", "102.1"), null);
  assert.equal(queue.context([child], "all", "102.10").next, child);
  assert.equal(queue.context([note], "all", "102.1").next, note);
  assert.equal(queue.context([], "all", "102.1").empty, true);
});
