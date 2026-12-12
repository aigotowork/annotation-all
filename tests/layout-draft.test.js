import assert from "node:assert/strict";
import test from "node:test";
import { LayoutDraft } from "../extension/domain/layout-draft.js";

test("Annotation All kinds support nested container reparenting and reject cycles atomically", () => {
  const rect = (x, y) => ({ x, y, width: 200, height: 100 });
  const draft = new LayoutDraft()
    .add({ kind: "navigation", rect: rect(100, 100) })
    .add({ kind: "card", parent: 1, rect: rect(10, 20) })
    .add({ kind: "modal", rect: rect(400, 300) })
    .add({ kind: "tabs", parent: 2, rect: rect(5, 6) });
  const nested = draft.reparent(2, 3).reparent(3, 1);
  assert.deepEqual(nested.bounds(2), draft.bounds(2));
  assert.deepEqual(nested.bounds(4), draft.bounds(4));
  assert.equal(nested.snapshot().items.find(({ id }) => id === 2).parent, 3);
  assert.throws(() => nested.reparent(1, 2), /布局容器无效或形成循环/);
  assert.throws(() => nested.reparent(2, 4), /布局容器无效或形成循环/);
  const state = nested.snapshot();
  state.items.find(({ id }) => id === 1).parent = 2;
  assert.throws(() => new LayoutDraft(state), /布局容器无效或形成循环/);
  assert.deepEqual(new LayoutDraft(nested.snapshot()).snapshot(), nested.snapshot());
  assert.deepEqual(nested.bounds(4), draft.bounds(4));
});

test("layout keeps local geometry, stable identity and atomic parent changes", () => {
  const rect = (x, y) => ({ x, y, width: 70, height: 40 });
  const root = new LayoutDraft().add({ kind: "section", rect: rect(100, 200) })
    .add({ kind: "section", parent: 1, rect: rect(10, 10) })
    .add({ kind: "button", rect: rect(130, 230) });
  const nested = root.reparent(3, 2);
  assert.deepEqual(nested.bounds(3), rect(130, 230));
  assert.deepEqual(nested.snapshot().items[2].rect, rect(20, 20));
  assert.deepEqual(nested.edit(1, { rect: rect(200, 200) }).bounds(3), rect(230, 230));
  assert.throws(() => nested.reparent(1, 2), /循环/);
  assert.throws(() => nested.edit(3, { rect: { ...rect(1, 2), width: 0 } }), /无效/);
  assert.deepEqual(new LayoutDraft(nested.switchMode("wireframe").snapshot()).bounds(3), rect(130, 230));
  const ordered = nested.add({ kind: "text", parent: 2, rect: rect(0, 0) }).reparent(3, 2, "end");
  assert.deepEqual(ordered.snapshot().items.filter(({ parent }) => parent === 2).map(({ id }) => id), [4, 3]);
  assert.deepEqual(nested.remove(2).snapshot().items.map(({ id }) => id), [1]);
  assert.equal(nested.remove(2).add({ kind: "heading", rect: rect(4, 5) }).snapshot().items.at(-1).id, 4);
});
