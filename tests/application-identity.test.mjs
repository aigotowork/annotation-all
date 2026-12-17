import assert from "node:assert/strict";
import test from "node:test";
import { ApplicationIdentity } from "../extension/domain/application-identity.js";
import { SharedPageDraft } from "../extension/application/shared-page-draft.js";
import { ResourceAddress } from "../extension/domain/resource-address.js";
import { Submission } from "../server/submission.mjs";

const orders = { schemaVersion: 1, appId: "com.example.orders", displayName: "Orders", projectId: "checkout" };

test("application identity normalizes immutable values and rejects invalid declarations", () => {
  const identity = ApplicationIdentity.from({ ...orders, displayName: " Orders " });
  assert.deepEqual(identity.snapshot(), orders);
  assert.ok(Object.isFrozen(identity));
  assert.equal(ApplicationIdentity.from(null), null);
  for (const value of [[], "orders", { ...orders, schemaVersion: 2 }, { ...orders, appId: "localhost:4000" },
    { ...orders, projectId: "../checkout" }, { ...orders, displayName: " " }]) {
    assert.throws(() => ApplicationIdentity.from(value));
  }
});

test("cross-page evidence retains identities while submission identity follows the submitting document", () => {
  const other = { ...orders, appId: "com.example.docs", projectId: "", displayName: "Docs" };
  const page = (url, appinfo) => ({ url, appinfo, title: "Page", viewport: {}, screenshots: [],
    annotations: [{ id: url, comment: "Review", resources: [], markers: [] }] });
  const draft = new SharedPageDraft({ rootId: "100" });
  draft.update(draft.id, undefined, page("http://localhost:45678", other));
  draft.update(draft.id, undefined, page("http://localhost:56789", orders));
  const resource = draft.project(new ResourceAddress("100")).snapshot();
  const submission = Submission.publish({ id: "submission01", rootId: "100", stamp: "v1", images: false, react: false, appinfo: orders }, resource);
  assert.deepEqual(submission.appinfo, orders);
  assert.deepEqual(submission.resources[0].data.pages.map(page => page.appinfo), [other, orders]);
  assert.equal(Submission.publish({ rootId: "100", appinfo: null }, resource).appinfo, null);
});
