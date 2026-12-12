import { LibraryCallError, libraryCommand } from "../application/library-contract.js";
import { randomId } from "../domain/random-id.js";

const outbox = "library-sync:";
const sequence = "library-sync-sequence";
const blocked = "library-sync-conflict";
const binding = "library-sync-server";
const unavailable = new Set(["TRANSPORT_UNAVAILABLE", "WRITE_OUTCOME_UNKNOWN", "INTERNAL_ERROR"]);

export class LibraryReplica {
  #ready;
  #running = Promise.resolve();

  constructor(repository) { this.repository = repository; }

  #initialize() {
    this.#ready ??= this.repository.transact("readwrite", async (records) => {
      if (!await records.setting("replica-id")) await records.setting("replica-id", randomId());
    }).catch((error) => { this.#ready = undefined; throw error; });
    return this.#ready;
  }

  async #enqueue(records, roots, latestPage, submission) {
    const next = ((await records.setting(sequence)) ?? 0) + 1;
    await records.setting(sequence, next);
    await records.setting(outbox + String(next).padStart(16, "0"), {
      key: randomId(),
      call: { operation: "applyReplicaChange", args: [{ replicaId: await records.setting("replica-id"), roots,
        ...(latestPage && { latestPage }), ...(submission && { submission }) }] },
    });
  }

  async transact(mode, operation) {
    await this.#initialize();
    if (mode === "readonly") return this.repository.transact(mode, operation);
    return this.repository.transact(mode, async (records) => {
      const changes = new Map();
      let latestPage;
      let submission;
      const track = async (rootId, update) => {
        const base = changes.has(rootId) ? changes.get(rootId).base : (await records.header(rootId))?.stamp;
        changes.set(rootId, { rootId, ...(base && { base }), ...update });
      };
      const journal = {
        submission: (value) => { submission = value; },
        headers: () => records.headers(), header: (rootId) => records.header(rootId), get: (rootId) => records.get(rootId),
        setting: (key, ...values) => {
          if (key === "latestPage" && values.length) latestPage = values[0];
          return records.setting(key, ...values);
        },
        put: async (row, resource) => {
          await track(row.rootId, { stamp: row.stamp, resource });
          await records.put(row, resource);
        },
        remove: async (rootId) => {
          await track(rootId, { resource: null });
          await records.remove(rootId);
        },
      };
      const result = await operation(journal);
      if (changes.size) await this.#enqueue(records, [...changes.values()], latestPage, submission);
      return result;
    });
  }

  async status() {
    await this.#initialize();
    return this.repository.transact("readonly", async (records) => ({
      pending: (await records.keys(outbox)).length,
      error: await records.setting(blocked) ?? null,
    }));
  }

  async isBound() {
    return this.repository.transact("readonly", async (records) => Boolean(await records.setting(binding)));
  }

  synchronize(transport, recover) {
    const task = this.#running.then(() => this.#exchange(transport, recover));
    this.#running = task.catch(() => {});
    return task;
  }

  reset() {
    const task = this.#running.then(async () => {
      await this.repository.clear();
      this.#ready = undefined;
      await this.#initialize();
    });
    this.#running = task.catch(() => {});
    return task;
  }

  async #exchange(transport, recover) {
    await this.#initialize();
    try {
      const identity = { operation: "replicaIdentity", args: ["numeric"] };
      const server = await transport(identity, libraryCommand(identity));
      await this.repository.transact("readwrite", async (records) => {
        const previous = await records.setting(binding);
        if (!server || (previous && previous !== server)) {
          throw new LibraryCallError("LIBRARY_CHANGED", "当前端口指向另一套服务器数据库；请恢复原素材库。待同步内容仍保存在插件中。");
        }
        if (!previous) await records.setting(binding, server);
      });
      await this.#replenish(transport);
      await recover();
      const names = await this.repository.transact("readonly", (records) => records.keys(outbox));
      const conflicts = new Set();
      let problem = null;
      for (const name of names) {
        const entry = await this.repository.transact("readonly", (records) => records.setting(name));
        const rootIds = entry.call.args[0].roots.map(({ rootId }) => rootId);
        if (rootIds.some((rootId) => conflicts.has(rootId))) {
          for (const rootId of rootIds) conflicts.add(rootId);
          continue;
        }
        try {
          await transport(entry.call, libraryCommand(entry.call), entry.key);
          await this.repository.transact("readwrite", (records) => records.setting(name, null));
        } catch (error) {
          if (!error.code || unavailable.has(error.code)) throw error;
          for (const rootId of rootIds) conflicts.add(rootId);
          problem ??= error.message;
        }
      }
      const call = { operation: "replicaState", args: [] };
      const state = await transport(call, libraryCommand(call));
      return this.repository.transact("readwrite", async (records) => {
        const outstanding = await records.keys(outbox);
        for (const name of outstanding) {
          const { call } = await records.setting(name);
          for (const { rootId } of call.args[0].roots) conflicts.add(rootId);
        }
        const local = await records.headers();
        const stamps = new Map(local.map(({ rootId, stamp }) => [rootId, stamp]));
        for (const { row, resource } of state.roots) {
          const previous = stamps.get(row.rootId);
          stamps.delete(row.rootId);
          if (conflicts.has(row.rootId)) continue;
          if (previous !== row.stamp) await records.put(row, resource);
        }
        for (const rootId of stamps.keys()) if (!conflicts.has(rootId)) await records.remove(rootId);
        if (!conflicts.has(await records.setting("latestPage"))) await records.setting("latestPage", state.latestPage);
        await records.setting(blocked, problem);
        return true;
      });
    } catch (error) {
      if (!unavailable.has(error.code)) {
        await this.repository.transact("readwrite", (records) => records.setting(blocked, error.message));
      }
      return false;
    }
  }

  async #replenish(transport) {
    const request = await this.repository.transact("readwrite", async (records) => {
      const ranges = await records.setting("root-ranges") ?? [];
      if (ranges.reduce((count, { first, last }) => count + last - first + 1, 0) >= 8) return null;
      const key = await records.setting("root-range-request") ?? randomId();
      await records.setting("root-range-request", key);
      return { key, replicaId: await records.setting("replica-id") };
    });
    if (!request) return;
    const call = { operation: "reserveRootNumbers", args: [request.replicaId] };
    const range = await transport(call, libraryCommand(call), request.key);
    await this.repository.transact("readwrite", async (records) => {
      await records.setting("root-ranges", [...(await records.setting("root-ranges") ?? []), range]);
      await records.setting("root-range-request", null);
    });
  }

  async isPending(rootId) {
    return this.repository.transact("readonly", async (records) => {
      for (const name of await records.keys(outbox)) {
        const { call } = await records.setting(name);
        if (call.args[0].roots.some((root) => root.rootId === rootId)) return true;
      }
      return false;
    });
  }
}
