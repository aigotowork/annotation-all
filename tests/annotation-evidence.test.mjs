import test from "node:test";
import assert from "node:assert/strict";
import { SqliteResourceRepository } from "../server/repository.mjs";
import { Submission } from "../server/collaboration.mjs";
import { ResourceLibrary } from "../extension/application/resource-library.js";
import { connectLibrary, inProcessLibraryTransport } from "../extension/application/library-client.js";
import { LibraryWorkspace } from "../ui/library/workspace.js";
import { validateEvidence } from "../extension/domain/annotation-evidence.js";

const file = { kind: "file", data: { name: "trace.txt", mimeType: "text/plain", content: "YQ==" } };
const image = { kind: "image", data: { name: "order.png", mimeType: "image/png", content: "Yg==" } };

function setup(t) {
  const db = new SqliteResourceRepository(":memory:");
  t.after(() => db.close());
  const transport = inProcessLibraryTransport(new ResourceLibrary(db));
  const library = connectLibrary((call, cmd) => db.request(cmd.write, () => transport(call, cmd)));
  return new LibraryWorkspace({ library });
}

test("attachment drafts survive reopening and publish as one root with ordered Markdown and submission bytes", async t => {
  const workspace = setup(t);
  const { library } = workspace;
  const draft = await workspace.edit({});
  draft.resource.evidence = [image, file];
  draft.resource.data.body = "Checkout";
  await workspace.persist(draft);
  assert.deepEqual(await library.search(), []);
  const restored = await workspace.edit({});
  assert.deepEqual(restored.resource.evidence, [image, file]);
  const { address } = await workspace.save(restored);
  assert.equal((await workspace.edit({})).hasDraft, false);
  const edit = await workspace.edit({ address });
  assert.deepEqual(edit.savedEvidence.map(item => item.localId), ["1", "2"]);
  edit.resource.evidence = [{ localId: "2" }, { localId: "1" }];
  await workspace.save(edit);
  assert.equal((await library.search()).length, 1);
  assert.match(await workspace.format(address), /100\.2\.txt.*100\.1\.png/s);
  const [{ resource }] = (await library.replicaState()).roots;
  const bytes = [];
  const result = Submission.publish({ rootId: address.rootId, images: true }, resource, (_, data) => bytes.push(data.toString()));
  assert.deepEqual(bytes, ["a", "b"]);
  assert.match(result.markdown, /trace\.txt.*order\.png/s);
  assert.deepEqual(Submission.publish({ rootId: address.rootId, images: false }, resource).attachments, []);
});

test("nested edits retain other children, links, stamps and sequence; invalid saves leave the draft intact", async t => {
  const workspace = setup(t);
  const { library } = workspace;
  const { address: owner } = await library.publish(file);
  const draft = await workspace.edit({ owner });
  draft.resource.evidence = [file, image];
  draft.resource.relations.push({ kind: "owns", localId: "4", resource: { kind: "annotation", data: { body: "keep" } } });
  const { address } = await workspace.save(draft);
  const edit = await workspace.edit({ address });
  const { observation, resource } = edit;
  await workspace.persist(edit);
  for (const evidence of [[{ localId: "4" }], [file, { localId: "5" }, { localId: "5" }], [image, { kind: "annotation", data: {} }]]) {
    await assert.rejects(observation.save({ ...resource, evidence }), { code: "INVALID_RESOURCE" });
  }
  assert.ok((await workspace.edit({ address })).hasDraft);
  await observation.save({ ...resource, evidence: [{ localId: "5" }] });
  await assert.rejects(observation.save(resource), { code: "VERSION_CONFLICT" });
  const next = await workspace.edit({ address });
  assert.equal(next.hasDraft, false);
  await next.observation.save({ ...next.resource, evidence: [image, { localId: "5" }] });
  const saved = await workspace.edit({ address });
  assert.deepEqual(saved.resource.relations, [{ kind: "annotates", target: owner.snapshot() },
    ...["4", "7", "5"].map(localId => ({ kind: "owns", localId }))]);
  assert.equal(saved.savedEvidence[1].data.content, file.data.content);
  assert.equal((await library.search()).length, 1);
});

test("reject empty, oversized and over-budget batches before reading files", () => {
  const max = 2 * 1024 * 1024;
  assert.throws(() => validateEvidence([], [0]), /空文件/);
  assert.throws(() => validateEvidence([], [max + 1]), /单个/);
  assert.throws(() => validateEvidence([max], [max, max, 1]), /合计/);
  assert.throws(() => validateEvidence([1], [1, 1, 1, 1, 1]), /5 个/);
});
