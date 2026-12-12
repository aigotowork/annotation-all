import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { createLibraryServer } from "../server/index.mjs";
import { SqliteResourceRepository } from "../server/repository.mjs";
import { ResourceLibrary } from "../extension/application/resource-library.js";
import { connectLibrary, inProcessLibraryTransport } from "../extension/application/library-client.js";
import { httpLibraryTransport } from "../extension/infrastructure/server-library.js";

const note = (body) => ({ kind: "annotation", data: { body }, relations: [] });

test("HTTP library preserves aggregate operations, retry receipts and attachments across restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "annotation-server-"));
  const filename = join(directory, "library.sqlite");
  let server;

  async function start() {
    server = createLibraryServer({ filename });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
  }

  async function close() {
    const closed = once(server, "close");
    server.close();
    await closed;
  }

  async function call(operation, args, { key, status = 200, headers = {} } = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/library`, {
      method: "POST",
      headers: { "Content-Type": "application/json",
        ...(key && { "Idempotency-Key": key }), ...headers },
      body: JSON.stringify({ operation, args }),
    });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return status === 200 ? result.value : result.error.code;
  }

  const content = "SGk=";
  const tree = note("Source");
  tree.relations.push({ kind: "owns", localId: "1", resource: {
    kind: "file", data: { name: "test.txt", mimeType: "text/plain", content }, relations: [],
  } });

  try {
    await start();
    assert.equal(await call("search", [], { status: 400, headers: { "Content-Type": "text/plain" } }), "BAD_REQUEST");
    assert.equal(await call("move", [{}, {}, "stamp", "stamp"], { key: "bad-address", status: 400 }), "BAD_REQUEST");
    assert.equal(await call("constructor", [], { status: 400 }), "BAD_REQUEST");
    assert.equal(await call("publish", [{ kind: "unknown", data: {} }], { key: "invalid", status: 422 }), "INVALID_RESOURCE");
    const source = await call("publish", [tree], { key: "source" });
    const destination = await call("publish", [note("Destination")], { key: "destination" });
    assert.equal(source.address.rootId, "100");
    assert.equal(destination.address.rootId, "101");
    const file = { rootId: source.address.rootId, localPath: ["1"] };
    const move = [file, destination.address, source.stamp, destination.stamp];
    assert.equal(await call("move", [...move.slice(0, 3), "stale"], { key: "stale", status: 409 }), "VERSION_CONFLICT");
    assert.equal((await call("open", [file])).resource.data.content, content);
    const [moved, replayed] = await Promise.all([call("move", move, { key: "move" }), call("move", move, { key: "move" })]);
    assert.deepEqual(moved, replayed);
    assert.equal(moved.address.rootId, destination.address.rootId);
    assert.equal((await call("open", [file])).state, "missing");
    assert.equal(await call("save", [destination.address, note("Stale"), destination.stamp], { key: "old", status: 409 }), "VERSION_CONFLICT");

    await close();
    const db = new DatabaseSync(filename, { readOnly: true });
    try {
      const row = db.prepare("SELECT resource FROM roots WHERE root_id = ?").get(destination.address.rootId);
      assert.ok(!row.resource.includes("SGk="));
      assert.equal(db.prepare("SELECT hex(bytes) AS content FROM binaries WHERE root_id = ?")
        .get(destination.address.rootId).content, "4869");
    } finally { db.close(); }
    await start();
    assert.deepEqual(await call("move", move, { key: "move" }), moved);
    assert.equal(await call("publish", [note("New data")], { key: "source", status: 409 }), "IDEMPOTENCY_KEY_REUSED");
    const exported = await call("export", [destination.address]);
    assert.equal(exported.resources.length, 2);
    assert.equal(exported.resources.find(({ kind }) => kind === "file").data.content, content);
    const endpoint = `http://127.0.0.1:${server.address().port}/api/v1/library/resources`;
    assert.equal((await fetch(`${endpoint}/101.1`)).status, 200);
    const download = await fetch(`${endpoint}/101.1.txt`);
    assert.equal(download.status, 200);
    assert.match(download.headers.get("content-disposition"), /^attachment/);
    assert.equal(await download.text(), "Hi");

    const replicaId = "ReplicaId123";
    const range = await call("reserveRootNumbers", [replicaId], { key: "reserve" });
    assert.deepEqual(range, { first: 102, last: 165 });
    assert.deepEqual(await call("reserveRootNumbers", [replicaId], { key: "reserve" }), range);
    const next = await call("publish", [note("Server advances past reserved range")], { key: "after-range" });
    assert.equal(next.address.rootId, "166");
    const roots = [{ rootId: "102", resource: tree, stamp: "created-offline" }];
    const change = { replicaId, roots };
    assert.equal(await call("applyReplicaChange", [{ ...change, replicaId: "OtherClient1" }], { key: "wrong-range", status: 400 }), "BAD_REQUEST");
    await call("applyReplicaChange", [change], { key: "offline" });
    const entry = { rootId: "102", localPath: ["1"] };
    assert.equal((await call("open", [entry])).resource.data.content, content);
    await call("remove", [{ rootId: "102", localPath: [] }, "created-offline"], { key: "delete" });
    assert.equal(await call("applyReplicaChange", [change], { key: "reused", status: 400 }), "BAD_REQUEST");

    assert.equal(await call("pageDraft", ["https://example.com/"], { status: 404 }), "NOT_FOUND");
  } finally {
    if (server?.listening) await close();
    await rm(directory, { recursive: true });
  }
});

async function exerciseObjects(transport) {
  const library = connectLibrary(transport);
  const published = await library.publish(note("Source"));
  const destination = await library.publish(note("Destination"));
  const [entry] = await library.search({ text: "Source" });
  const handle = library.resource(entry.address);
  const source = await handle.open();
  assert.equal(source.snapshot.resource.data.body, "Source");

  const changedDestination = await destination.save(note("Destination changed"));
  await assert.rejects(source.moveTo(destination), { code: "VERSION_CONFLICT" });
  assert.equal((await handle.open()).snapshot.resource.data.body, "Source");
  const otherConnection = connectLibrary(transport);
  const foreignDestination = await otherConnection.resource(changedDestination.address).open();
  await assert.rejects(source.moveTo(foreignDestination), { code: "BAD_REQUEST" });

  const moved = await source.moveTo(changedDestination);
  assert.equal(moved.address.rootId, destination.address.rootId);
  assert.equal((await source.open()).state, "missing");
  assert.equal((await moved.export()).resources[0].data.body, "Source");
  const edited = await moved.save(note("Source edited"));
  await assert.rejects(moved.remove(), { code: "VERSION_CONFLICT" });
  await edited.remove();
  assert.equal((await moved.open()).state, "missing");
}

test("same object workflow runs over in-process and HTTP transports", async (t) => {
  await t.test("in-process", async () => {
    const repository = new SqliteResourceRepository(":memory:");
    const dispatch = inProcessLibraryTransport(new ResourceLibrary(repository));
    try { await exerciseObjects((call, { write }) => repository.request(write, () => dispatch(call))); }
    finally { repository.close(); }
  });

  await t.test("HTTP", async () => {
    const server = createLibraryServer({ filename: ":memory:" });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const endpoint = `http://127.0.0.1:${server.address().port}/api/v1/library`;
      await exerciseObjects(httpLibraryTransport({ endpoint }));
    } finally {
      const closed = once(server, "close");
      server.close();
      await closed;
    }
  });
});
