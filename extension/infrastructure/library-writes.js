import { LibraryCallError, libraryCommand } from "../application/library-contract.js";
import { randomId } from "../domain/random-id.js";

// One outstanding mutation per storage target. Draft autosaves are independent of publication.
export class LibraryWrites {
  #active = new Set();

  constructor(repository) { this.repository = repository; }

  #record(selection, next, expectedKey) {
    return this.repository.transact(next === undefined ? "readonly" : "readwrite", async (records) => {
      const name = `pending-library-write:${selection}`;
      const pending = await records.setting(name);
      if (next !== undefined) {
        if (pending?.key !== expectedKey) throw new LibraryCallError("WRITE_BUSY", "素材库正在确认另一项操作");
        await records.setting(name, next);
      }
      return pending;
    });
  }

  async pending(selection) {
    const pending = await this.#record(selection);
    return pending?.call.operation ?? null;
  }

  async acknowledge(selection, key) {
    await this.repository.transact("readwrite", async (records) => {
      const name = `pending-library-write:${selection}`;
      const pending = await records.setting(name);
      if (pending?.key === key && Object.hasOwn(pending, "value")) await records.setting(name, null);
    });
  }

  async execute(selection, transport, call, { draftId, recover = false } = {}) {
    if (this.#active.has(selection)) throw new LibraryCallError("WRITE_BUSY", "素材库正在确认另一项操作");
    this.#active.add(selection);
    try {
      let intent = await this.#record(selection);
      if (intent) {
        if ((!recover && !(draftId && draftId === intent.draftId)) ||
            (typeof recover === "string" && recover !== intent.call.operation)) {
          throw new LibraryCallError("WRITE_PENDING", "请先确认上一次素材库操作");
        }
      } else {
        if (recover) return null;
        intent = { key: randomId(), call, draftId };
        await this.#record(selection, intent);
      }
      const command = libraryCommand(intent.call);
      try {
        if (!Object.hasOwn(intent, "value")) {
          intent.value = await transport(intent.call, command, intent.key);
          await this.#record(selection, intent, intent.key);
        }
        return { key: intent.key, operation: intent.call.operation, value: intent.value,
          replayed: call !== null && JSON.stringify(intent.call) !== JSON.stringify(call) };
      } catch (error) {
        if (["BAD_REQUEST", "RESOURCE_NOT_FOUND", "VERSION_CONFLICT", "INVALID_RESOURCE", "NUMBERS_UNAVAILABLE", "PAYLOAD_TOO_LARGE", "IDEMPOTENCY_KEY_REUSED"].includes(error.code)) {
          await this.#record(selection, null, intent.key);
        }
        throw error;
      }
    } finally {
      this.#active.delete(selection);
    }
  }
}
