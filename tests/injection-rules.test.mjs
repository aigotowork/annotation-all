import test from "node:test";
import assert from "node:assert/strict";
import { InjectionRules, InjectionSite } from "../extension/domain/injection-rules.js";
import { SiteActivation } from "../extension/application/site-activation.js";

test("site permissions can span ports but activation cannot", () => {
  const first = new InjectionSite("http://LOCALHOST:6012/");
  const second = new InjectionSite("http://localhost:4400");
  const rules = new InjectionRules().add(first).add(second).remove(second);
  assert.deepEqual(rules.origins, ["http://localhost:6012"]);
  assert.equal(first.pattern, second.pattern);
  assert.ok(rules.match("http://localhost:6012/iframe.html?id=a"));
  for (const url of [second.origin, "https://localhost:6012", "http://sub.localhost:6012", "blob:http://localhost:6012/id"]) assert.equal(rules.match(url), undefined);
  assert.deepEqual(rules.remove(first).origins, []);
});

test("concurrent edits serialize and failed writes preserve the saved sites", async () => {
  const first = "https://example.org:4010", second = "https://example.org:4011";
  let stored = {}, fail = false;
  const sites = new SiteActivation({
    tabs: { query: async () => [] },
    storage: { local: { get: async () => stored, set: async value => {
      if (fail) throw new Error("quota");
      stored = value;
    } } },
  });
  await Promise.all([first, second].map(origin => sites.request("add", origin)));
  assert.deepEqual(await sites.request("remove", first), [second]);
  fail = true;
  await assert.rejects(sites.request("add", first), /quota/);
  assert.deepEqual(await sites.request("list"), [second]);
  fail = false;
  assert.deepEqual(await sites.request("remove", second), []);
  assert.deepEqual(stored.annotationInjectionOrigins, []);
});

test("rules cannot grant wildcard, credentialed or non-web access", () => {
  for (const value of ["*", "https://*.example.org", "https://user@example.org", "https://example.org/path", "file:///tmp", "chrome://extensions", ""]) {
    assert.throws(() => new InjectionSite(value));
  }
});
