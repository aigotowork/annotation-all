import { test } from "node:test";
import assert from "node:assert/strict";
import { Resource } from "../extension/domain/resource.js";
import { ResourceLibrary } from "../extension/application/resource-library.js";
import { PageResources } from "../extension/application/page-resources.js";

class MemoryRepository {
  #roots = new Map();
  #headers = new Map();
  #settings = new Map();

  async transact(_mode, operation) {
    const roots = structuredClone(this.#roots);
    const headers = structuredClone(this.#headers);
    const settings = structuredClone(this.#settings);
    const result = await operation({
      headers: () => [...headers.values()],
      header: (rootId) => headers.get(rootId),
      get: (rootId) => roots.get(rootId),
      put: (header, resource) => { headers.set(header.rootId, header); roots.set(header.rootId, resource); },
      remove: (rootId) => { headers.delete(rootId); roots.delete(rootId); },
      setting(key, ...values) {
        if (!values.length) return settings.get(key);
        if (values[0] === null) settings.delete(key);
        else settings.set(key, values[0]);
      },
    });
    this.#roots = roots;
    this.#headers = headers;
    this.#settings = settings;
    return structuredClone(result);
  }
}

const at = (rootId, ...localPath) => ({ rootId, localPath });
const annotation = (body = "", relations = []) => ({ kind: "annotation", data: { body }, relations });
const owns = (localId, resource) => ({ kind: "owns", localId, resource });
const link = (kind, target, options) => ({ kind, target, ...options });
const png = { mimeType: "image/png", dataUrl: "data:image/png;base64,AA==" };
const draftFile = { name: "notes.txt", mimeType: "text/plain", dataUrl: "data:text/plain;base64,YQ==" };
const file = { kind: "file", data: { name: "notes.txt", mimeType: "text/plain", content: "YQ==" } };

test("catalog recognizes displayed root numbers without matching unrelated title mentions", async () => {
  const library = new ResourceLibrary(new MemoryRepository());
  const item = await library.publish(annotation("Target", [owns("1", annotation("Child"))]));
  const number = `#${item.address.rootId}`;
  await library.publish(annotation(`See ${number} and #notes`));
  for (const text of [number, ` ${number}.1 `]) {
    assert.deepEqual((await library.search({ text })).map(row => row.address), [item.address]);
  }
  assert.equal((await library.search({ text: "#notes" })).length, 1);
  assert.deepEqual(await library.search({ text: number, kind: "image" }), []);
});

test("only published roots are searchable; sibling-local paths survive rename and reorder", async () => {
  const library = new ResourceLibrary(new MemoryRepository());
  const first = await library.publish(annotation("Page", [
    owns("1", annotation("Left", [owns("1", annotation("Private note"))])),
    owns("2", annotation("Right", [owns("1", annotation("Another note"))])),
  ]));
  assert.deepEqual(first.address, at("100"));
  const child = at("100", "1", "1");
  const outside = await library.publish(annotation("Outside", [link("references", child)]));
  assert.deepEqual(outside.address, at("101"));
  assert.deepEqual(await library.search({ text: "Private note" }), []);
  assert.equal((await library.search()).length, 2);
  assert.deepEqual((await library.browse(at("100", "1"))).children.map(({ address }) => address), [child]);
  assert.equal((await library.open(at("100", "2", "1"))).resource.data.body, "Another note");
  const oldExport = await library.export(outside.address);
  assert.deepEqual(oldExport.resources.map(({ address }) => address), [outside.address, child]);
  const root = await library.open(first.address);
  root.resource.relations.reverse();
  await library.save(first.address, root.resource, root.stamp);
  const note = await library.open(child);
  note.resource.data.title = "Renamed";
  note.resource.data.body = "Current content";
  await library.save(child, note.resource, note.stamp);
  assert.equal((await library.open(outside.address)).targets["100.1.1"].title, "Renamed");
  assert.equal((await library.export(outside.address)).resources[1].data.body, "Current content");
  assert.equal(oldExport.resources[1].data.body, "Private note");
});

test("move and promotion move the subtree atomically and preserve old references for cleanup", async () => {
  const library = new ResourceLibrary(new MemoryRepository());
  const original = at("100", "1");
  const child = annotation("Movable [100.1.1]", [owns("1", file), link("annotates", at("100", "1", "1"))]);
  const first = await library.publish(annotation("See [100.1]", [owns("1", child)]));
  const second = await library.publish(annotation("Destination"));
  const outside = await library.publish(annotation("Outside", [link("references", original)]));
  await assert.rejects(library.move(first.address, original, first.stamp, first.stamp), /成环/);
  const moved = await library.move(original, second.address, first.stamp, second.stamp);
  assert.deepEqual(moved.address, at("101", "1"));
  assert.deepEqual((await library.open(moved.address)).parent, second.address);
  assert.equal((await library.open(original)).state, "missing");
  assert.deepEqual((await library.export(first.address)).missing, [original]);
  assert.deepEqual((await library.export(outside.address)).missing, [original]);
  assert.deepEqual((await library.move(moved.address, second.address, moved.stamp, moved.stamp)).address, moved.address);
  await assert.rejects(library.promote(moved.address, second.stamp), /已变化/);
  const movedFile = at(moved.address.rootId, ...moved.address.localPath, "1");
  const promoted = await library.promote(moved.address, moved.stamp);
  assert.deepEqual(promoted.address, at("103"));
  assert.deepEqual(promoted.address.localPath, []);
  assert.deepEqual((await library.search({ text: "Movable" })).map(({ address }) => address), [promoted.address]);
  assert.equal((await library.open(movedFile)).state, "missing");
  assert.equal((await library.open(at(promoted.address.rootId, "1"))).resource.data.name, "notes.txt");
  assert.equal((await library.open(promoted.address)).resource.data.body, "Movable [103.1]");
  assert.deepEqual((await library.export(promoted.address)).missing, []);
  const embedded = await library.move(promoted.address, first.address, promoted.stamp, (await library.open(first.address)).stamp);
  assert.equal((await library.open(promoted.address)).state, "missing");
  assert.deepEqual(embedded.address, at("100", "2"));
  await library.remove(embedded.address, embedded.stamp);
  assert.equal((await library.open(embedded.address)).state, "missing");
});

test("ownership is a tree; link cycles and missing targets export once by full address", async () => {
  const library = new ResourceLibrary(new MemoryRepository());
  const missing = at("100", "2");
  const a = at("100");
  const b = at("100", "1");
  const page = annotation("", [owns("1", annotation("", [link("references", a), link("references", missing)])),
    link("references", b), link("references", missing)]);
  await library.publish(page);
  await assert.rejects(library.publish(annotation("", [owns("1", annotation()), owns("1", annotation())])), /重复/);
  const cycle = annotation();
  cycle.relations.push(owns("1", cycle));
  assert.throws(() => new Resource(cycle), /无环/);
  assert.deepEqual((await library.export(b)).resources.map(({ address }) => address), [b, a]);
  assert.deepEqual((await library.export(b)).missing, [missing]);
});

test("nested comments can annotate DOM, React, image and file targets with type-owned anchors", async () => {
  assert.throws(() => new Resource({ kind: "image", data: {} }), /文件内容/);
  assert.throws(() => new Resource(annotation("", [owns("old", annotation())])), /无效的素材 ID/);
  const library = new ResourceLibrary(new MemoryRepository());
  const react = await library.publish({ kind: "react-component", data: { name: "OrderList" } });
  const dom = { kind: "dom-element", data: { url: "https://example.com/", locators: [{ strategy: "css", value: "h1" }],
    observed: { tag: "h1" } } };
  const page = await library.publish(annotation("Page", [owns("1", dom), owns("2", file),
    owns("3", { kind: "image", data: { mimeType: "image/png", content: "AA==" } })]));
  const anchor = { type: "image-rect", x: 8, y: 12, width: 80, height: 45 };
  const image = at("101", "3");
  const review = await library.addComment(image, annotation("Review", [link("annotates", image, { anchor }),
    link("annotates", react.address), link("annotates", at("101", "1")),
    link("annotates", at("101", "2"), { anchor: { type: "file-lines", start: 2, end: 5 } })]), page.stamp);
  for (const target of [image, react.address, at("101", "1"), at("101", "2")]) {
    assert.deepEqual((await library.open(target)).annotations.map(({ address }) => address), [review.address]);
  }
  assert.deepEqual((await library.open(review.address)).resource.relations[0].anchor, anchor);
  assert.deepEqual(await library.search({ text: "Review" }), []);
  await assert.rejects(library.publish(annotation("", [link("annotates", react.address, { anchor })])), /不支持/);
});

test("page capture projects DOM comments, image pins, descriptions and files into one published root", async () => {
  const library = new ResourceLibrary(new MemoryRepository());
  const url = "https://example.com/orders";
  const viewport = { width: 400, height: 300 };
  const note = { id: "comment", label: 1, comment: "修正标题 [.1]", styleChanges: [],
    markers: [{ resourceId: "1", point: { x: 12, y: 20 } }], resources: [{
      id: "1", kind: "dom-element", url, locators: [{ strategy: "css", value: "h1" }], observed: { tag: "h1" },
    }, { id: "2", kind: "file", ...draftFile, note: { id: "file-note", body: "Review attachment" } }] };
  const other = { ...note, id: "other", comment: "另一条批注", resources: [], markers: [] };
  const screenshot = {
    id: "capture", kind: "image", ...png,
    capture: { viewport, annotations: [note, { ...other, id: "deleted", label: 3, markers: note.markers }],
      captureRegion: { x: 10, y: 10, width: 50, height: 50 } }, imageReview: {
      description: { id: "description", body: "补充" },
      marks: [{ id: "A1", resourceId: "pin", tool: "pin", comment: "留白", points: [{ x: 15, y: 15 }], region: { x: 3, y: 7 } }],
      attachments: [{ id: "file", ...draftFile }],
    },
  };
  const page = new PageResources({ id: "100", title: "Orders", url, viewport, annotations: [note, other], screenshots: [screenshot] });
  const resource = page.snapshot();
  const published = await library.publish(resource);
  const draft = await library.export(published.address);
  assert.equal(draft.resources.length, 10);
  const [root] = await library.search();
  assert.equal(root.kind, "page-feedback");
  const feedback = await library.open(root.address);
  assert.deepEqual(feedback.resource.data, { title: "Orders", url, viewport });
  assert.deepEqual(feedback.children.map(({ address }) => address), [at("100", "1"), at("100", "2"), at("100", "3")]);
  await assert.rejects(library.save(root.address, feedback.resource, feedback.stamp), /请编辑其中的批注/);
  const captureAddress = at("100", "3");
  const capture = await library.open(captureAddress);
  assert.equal(capture.resource.data.url, undefined);
  assert.deepEqual(capture.resource.data.pageMarkers[0], { point: { x: 2, y: 10 }, label: "100.1",
    annotation: at("100", "1"), target: at("100", "1", "1") });
  assert.deepEqual(capture.resource.data.pageMarkers[1], { point: { x: 2, y: 10 }, label: 3 });
  assert.deepEqual(draft.missing, []);
  assert.deepEqual(capture.resource.data.drawing[0].annotation, at("100", "3", "1"));
  assert.deepEqual((await library.open(at("100", "3", "1"))).resource.relations[0],
    link("annotates", captureAddress, { anchor: { type: "image-point", x: 3, y: 7 } }));
  const child = (await library.open(at("100", "1"))).resource;
  assert.equal(child.data.page, undefined);
  assert.equal(child.data.body, "修正标题 [100.1.1]");
  assert.deepEqual(child.relations,
    [{ kind: "owns", localId: "1" }, link("annotates", at("100", "1", "1")),
      { kind: "owns", localId: "2" }]);
  const attachment = at("100", "1", "2");
  assert.deepEqual((await library.open(at("100", "1", "2", "1"))).resource.relations,
    [link("annotates", attachment)]);
  assert.deepEqual((await library.open(at("100", "3", "3"))).parent, captureAddress);

  const body = "[.1] 这里情况如何 [.2]";
  const direct = new PageResources({ id: "101", title: "Orders", url, viewport,
    annotations: [{ ...note, comment: body }], screenshots: [screenshot] });
  const saved = await library.publish(direct.snapshot());
  const standalone = await library.open(saved.address);
  assert.equal(standalone.resource.kind, "annotation");
  assert.equal(standalone.resource.data.body, "[101.1] 这里情况如何 [101.2]");
  assert.deepEqual(standalone.resource.data.page, { title: "Orders", url, viewport });
  assert.deepEqual(standalone.children.map(({ kind }) => kind), ["dom-element", "file", "image"]);
  assert.equal(standalone.resource.data.url, undefined);
  assert.deepEqual((await library.open(at("101", "3"))).resource.data.pageMarkers[0].annotation, at("101"));
  assert.deepEqual(standalone.resource.data.markers[0].target, at("101", "1"));
});

test("the shared draft owns publication, page versions and rotation", async () => {
  const library = new ResourceLibrary(new MemoryRepository());
  const url = "https://example.com/";
  const page = { url, title: "Orders", viewport: { width: 400, height: 300 }, screenshots: [],
    annotations: [{ id: "note", label: 1, comment: "First", resources: [], markers: [] }] };
  const { id } = await library.pageDraft(url);
  assert.match(id, /^[A-Za-z0-9]{12}$/);
  const first = await library.updatePageDraft(id, null, page);
  assert.equal(first.id, id);
  assert.match(await library.formatPageDraft(id, first.page.version, page), /First/);
  assert.deepEqual(await library.search(), []);
  await assert.rejects(library.submitPageDraft(id, null, page), { code: "VERSION_CONFLICT" });
  const updated = await library.submitPageDraft(id, first.page.version, page);
  assert.equal(updated.address.rootId, "100");
  assert.notEqual(updated.draft.id, id);
  assert.match(updated.draft.id, /^[A-Za-z0-9]{12}$/);
  assert.equal(updated.draft.hasContents, false);
  assert.equal((await library.latestPage()).resources.find(({ kind }) => kind === "annotation").data.body, "First");
  await assert.rejects(library.submitPageDraft(id, first.page.version, page), { code: "VERSION_CONFLICT" });
});

test("saved cross-page feedback keeps the submitting identity independently of evidence order", async () => {
  const library = new ResourceLibrary(new MemoryRepository());
  const orders = { schemaVersion: 1, appId: "com.example.orders", displayName: "Orders", projectId: "" };
  const docs = { ...orders, appId: "com.example.docs", displayName: "Docs" };
  const first = await library.pageDraft("http://localhost:5000", docs);
  assert.deepEqual((await library.pageDraft("http://localhost:5000")).page.appinfo, docs);
  const page = (url, appinfo) => ({ url, appinfo, title: "Page", viewport: {}, screenshots: [],
    annotations: [{ id: url, comment: "Review", resources: [], markers: [] }] });
  await library.updatePageDraft(first.id, null, page("http://localhost:5000", docs));
  const current = page("http://localhost:6000", orders);
  const saved = await library.submitPageDraft(first.id, null, current, null, undefined, orders);
  const root = (await library.export(saved.address)).resources[0];
  assert.deepEqual(root.data.appinfo, orders);
  assert.deepEqual(root.data.pages.map(page => page.appinfo), [docs, orders]);
});

test("draft identity and all child addresses survive copy, cross-page edits, deletion and publication", async () => {
  const library = new ResourceLibrary(new MemoryRepository());
  const page = (url, id) => ({ url, title: url, viewport: { width: 400, height: 300 }, screenshots: [],
    annotations: [{ id, label: 1, comment: "First [.1]", markers: [], resources: [{ id: "1", kind: "http-link", url }] }] });
  const firstPage = page("https://example.com/first", "first");
  const initial = await library.pageDraft(firstPage.url);
  assert.equal(initial.rootId, "100");
  const first = await library.updatePageDraft(initial.id, null, firstPage);
  assert.deepEqual(first.addresses.first, at("100", "1"));
  assert.deepEqual(first.addresses["first:1"], at("100", "1", "1"));
  const secondPage = page("https://example.com/second", "second");
  const second = await library.updatePageDraft(initial.id, null, secondPage);
  assert.equal(second.pages.length, 2);
  assert.deepEqual(second.addresses.first, first.addresses.first);
  const markdown = await library.formatPageDraft(initial.id, second.page.version, secondPage);
  assert.match(markdown, /\[100\.1\.1\]/);
  assert.doesNotMatch(markdown, /draft\./);
  const copied = await library.pageDraft(secondPage.url);
  assert.equal(copied.page.version, second.page.version);
  assert.deepEqual(copied.addresses, second.addresses);
  const saved = await library.submitPageDraft(initial.id, second.page.version, secondPage);
  assert.equal(saved.address.rootId, initial.rootId);
  const exported = await library.export(saved.address);
  assert.equal(exported.resources.find(({ address }) => address.localPath.join(".") === "1").data.body, "First [100.1.1]");
  const next = await library.pageDraft(firstPage.url);
  assert.equal(next.rootId, "101");
  assert.deepEqual(next.pages, []);
});

test("reserved addresses are not reused after deletion and duplicate capture identities are rejected", async () => {
  const library = new ResourceLibrary(new MemoryRepository());
  const page = { url: "https://example.com/", title: "Orders", viewport: { width: 400, height: 300 }, screenshots: [],
    annotations: [{ id: "first", label: 1, comment: "First", markers: [], resources: [] }] };
  const initial = await library.pageDraft(page.url);
  const first = await library.updatePageDraft(initial.id, null, page);
  const removed = await library.updatePageDraft(initial.id, first.page.version, { ...page, annotations: [] });
  const replacement = await library.updatePageDraft(initial.id, removed.page.version, {
    ...page, annotations: [{ ...page.annotations[0], id: "second" }],
  });
  assert.deepEqual(replacement.addresses.second, at("100", "2"));
  await assert.rejects(library.updatePageDraft(initial.id, replacement.page.version, {
    ...page, screenshots: [{ id: "first", name: "Duplicate", ...png, capture: { viewport: page.viewport, annotations: [] } }],
  }), /身份重复/);
  assert.deepEqual((await library.pageDraft(page.url)).addresses.second, at("100", "2"));
});

test("copy resolves published references and submission rejects unseen changes on another page", async () => {
  const library = new ResourceLibrary(new MemoryRepository());
  const reference = await library.publish(annotation("Existing referenced evidence"));
  const page = (url, id, comment) => ({ url, title: "Orders", viewport: { width: 400, height: 300 }, screenshots: [],
    annotations: [{ id, label: 1, comment, markers: [], resources: [] }] });
  const a = page("https://example.com/a", "a", `[${reference.address.rootId}]`);
  const b = page("https://example.com/b", "b", "Second page");
  const initial = await library.pageDraft(a.url);
  const savedA = await library.updatePageDraft(initial.id, null, a);
  const savedB = await library.updatePageDraft(initial.id, null, b);
  const review = savedB.pages.map(({ url, version }) => [url, version]);
  const markdown = await library.formatPageDraft(initial.id, savedB.page.version, b);
  assert.match(markdown, /Existing referenced evidence/);
  assert.doesNotMatch(markdown, /unavailable/);
  await library.updatePageDraft(initial.id, savedA.page.version, { ...a, annotations: [{ ...a.annotations[0], comment: "Changed elsewhere" }] });
  await assert.rejects(library.submitPageDraft(initial.id, savedB.page.version, b, null, review), { code: "VERSION_CONFLICT" });
  assert.equal((await library.search()).length, 1);
  const current = await library.pageDraft(b.url);
  assert.equal(current.rootId, initial.rootId);
});

test("publication retains unchanged child addresses and allocates new ones after a change of parent", () => {
  const url = "https://example.com/";
  const note = { id: "note", label: 1, comment: "  See [.1]  ", markers: [],
    resources: [{ id: "1", kind: "http-link", url }] };
  const page = { url, title: "Page", viewport: { width: 400, height: 300 }, screenshots: [], annotations: [note] };
  const project = (annotations, slots) => new PageResources({ ...page, id: "100", annotations }, slots);
  const first = project([note]);
  const copy = project([note], first.slots);
  assert.equal(copy.snapshot().data.body, "  See [100.1]  ");
  const grouped = project([note, { ...note, id: "other" }], copy.slots);
  assert.equal(grouped.snapshot().relations[0].resource.data.body, "  See [100.2.1]  ");
  assert.ok(grouped.snapshot().relations.every(({ localId }) => localId !== "1"));
  const single = project([note], grouped.slots);
  assert.equal(single.snapshot().data.body, "  See [100.4]  ");
});

test("publishPageDraft publishes without rotating draft, supports repeated publish and submit, and detects external conflicts", async () => {
  const library = new ResourceLibrary(new MemoryRepository());
  const url = "https://example.com/publish";
  const makePage = (comment) => ({ url, title: "Orders", viewport: { width: 400, height: 300 }, screenshots: [],
    annotations: [{ id: "note", label: 1, comment, markers: [], resources: [] }] });
  const initial = await library.pageDraft(url);
  assert.equal(initial.rootId, "100");
  const saved = await library.updatePageDraft(initial.id, null, makePage("First"));
  const firstPublish = await library.publishPageDraft(initial.id, saved.page.version, makePage("First"));
  assert.equal(firstPublish.address.rootId, "100");
  assert.equal(firstPublish.draft.id, initial.id);
  assert.equal(firstPublish.draft.rootId, "100");
  assert.equal(firstPublish.draft.page.version, saved.page.version);
  assert.equal((await library.open(at("100", "1"))).resource.data.body, "First");

  const secondPublish = await library.publishPageDraft(initial.id, saved.page.version, makePage("Second"));
  assert.equal(secondPublish.address.rootId, "100");
  assert.equal(secondPublish.draft.id, initial.id);
  assert.equal(secondPublish.draft.page.version, saved.page.version);
  assert.equal((await library.open(at("100", "1"))).resource.data.body, "Second");

  const submitted = await library.submitPageDraft(initial.id, saved.page.version, makePage("Final"));
  assert.equal(submitted.address.rootId, "100");
  assert.notEqual(submitted.draft.id, initial.id);
  assert.equal(submitted.draft.rootId, "101");
  assert.equal((await library.open(at("100", "1"))).resource.data.body, "Final");

  const nextPage = await library.updatePageDraft(submitted.draft.id, null, makePage("Next"));
  const nextPublished = await library.publishPageDraft(submitted.draft.id, nextPage.page.version, makePage("Next"));
  assert.equal(nextPublished.address.rootId, "101");
  const child = await library.open(at("101", "1"));
  child.resource.data.body = "Modified externally";
  await library.save(at("101", "1"), child.resource, child.stamp);
  await assert.rejects(
    library.publishPageDraft(submitted.draft.id, nextPage.page.version, makePage("Conflict")),
    { code: "VERSION_CONFLICT" },
  );
});
