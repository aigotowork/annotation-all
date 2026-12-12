import { connectLibrary } from "../application/library-client.js";
import { LibraryCallError } from "../application/library-contract.js";

export class BrowserLibrary {
  #selection;

  constructor(runtime) {
    this.runtime = runtime;
    this.library = connectLibrary(async (call, command) => {
      const result = await this.#request("call", { call }, command.write);
      if (!command.recoverable) return result;
      await this.#acknowledge(result);
      return result.value;
    });
  }

  async #send(action, payload, write = false) {
    let reply;
    try { reply = await this.runtime.sendMessage({ type: "annotation.library", action, ...payload }); }
    catch {
      throw new LibraryCallError(write ? "WRITE_OUTCOME_UNKNOWN" : "LIBRARY_UNAVAILABLE",
        write ? "未收到写入确认；重新连接后可确认原操作" : "无法连接扩展后台");
    }
    if (!reply?.ok) throw new LibraryCallError(reply?.code ?? "LIBRARY_UNAVAILABLE", reply?.error ?? "素材库不可用");
    return reply.value;
  }

  async #request(action, payload, write) {
    this.#selection ??= this.#send("connect").catch((error) => {
      this.#selection = undefined;
      throw error;
    });
    return this.#send(action, { ...payload, selection: await this.#selection }, write);
  }

  kinds() { return this.#send("kinds"); }
  settings() { return this.#request("settings"); }
  updateSettings(patch) { return this.#request("updateSettings", { patch }); }
  openLibrary(address) { return this.#request("openLibrary", { address }); }
  syncStatus(retry = false) { return this.#request("syncStatus", { retry }); }
  resetLocalReplica() { return this.#request("resetLocalReplica"); }
  pendingWrite() { return this.#request("pendingWrite"); }
  async #acknowledge(result) {
    if (result) await this.#request("acknowledgeWrite", { key: result.key }).catch(() => {});
  }
  async recoverWrite() {
    const result = await this.#request("recoverWrite", {}, true);
    await this.#acknowledge(result);
    return result;
  }
  format(address) { return this.#request("format", { address }); }
  pageDraft() { return this.#request("pageDraft"); }
  updatePageDraft(id, version, page) { return this.#request("updatePageDraft", { id, version, page }, true); }
  formatPageDraft(id, version, page) { return this.#request("formatPageDraft", { id, version, page }); }
  copyPageDraft(id, version, page) { return this.#request("copyPageDraft", { id, version, page }); }
  async submitPageDraft(id, version, page, sharing, review) {
    const result = await this.#request("submitPageDraft", { id, version, page, sharing, review }, true);
    await this.#acknowledge(result);
    return result;
  }
}
