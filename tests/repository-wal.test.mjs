import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { SqliteResourceRepository } from "../server/repository.mjs";

test("WAL read-only requests do not block behind an in-flight async write transaction", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "aa-repo-wal-"));
  const repo = new SqliteResourceRepository(join(dir, "test.sqlite"));
  t.after(() => {
    repo.close();
    rmSync(dir, { recursive: true, force: true });
  });

  await repo.request(true, () => repo.transact("readwrite", (records) => {
    records.setting("probe", { ok: true });
  }));

  let releaseWrite;
  const writeHold = new Promise((resolve) => { releaseWrite = resolve; });
  const events = [];

  const writePromise = repo.request(true, async () => {
    events.push("write-start");
    await writeHold;
    await repo.transact("readwrite", (records) => {
      records.setting("probe", { ok: true, step: 2 });
    });
    events.push("write-end");
  });

  // Allow write transaction to enter BEGIN IMMEDIATE and pause on writeHold
  await new Promise((r) => setTimeout(r, 20));

  const readValue = await repo.request(false, () => {
    events.push("read-done");
    return repo.settingValue("probe");
  });

  assert.deepEqual(readValue, { ok: true });
  assert.deepEqual(events, ["write-start", "read-done"]);

  releaseWrite();
  await writePromise;
  const updated = await repo.request(false, () => repo.settingValue("probe"));
  assert.deepEqual(updated, { ok: true, step: 2 });
});
