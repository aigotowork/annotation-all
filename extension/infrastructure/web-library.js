import { connectLibrary } from "../application/library-client.js";
import { resourceKinds } from "../domain/resource-types.js";
import { LibraryWrites } from "./library-writes.js";
import { IndexedDbResourceRepository } from "./resource-repository.js";
import { httpLibraryTransport } from "./server-library.js";

export class WebLibrary {
  catalogRefreshInterval = 5000;
  #target = "server";
  #writes = new LibraryWrites(new IndexedDbResourceRepository());
  #transport = httpLibraryTransport({ endpoint: new URL("/api/v1/library", location.origin).href });

  library = connectLibrary(async (call, command) => {
    if (!command.recoverable) return this.#transport(call, command);
    const receipt = await this.#execute(call);
    return receipt.value;
  });

  kinds() { return resourceKinds; }
  format(address) { return this.library.resource(address).format(); }
  pendingWrite() { return this.#writes.pending(this.#target); }
  recoverWrite() { return this.#execute(null); }

  #execute(call) {
    const execute = async () => {
      const receipt = await this.#writes.execute(this.#target, this.#transport, call, { recover: call === null });
      if (receipt) await this.#writes.acknowledge(this.#target, receipt.key).catch(() => {});
      return receipt;
    };
    // Web Locks are unavailable on LAN HTTP origins. IndexedDB still serializes intent creation.
    return navigator.locks ? navigator.locks.request("annotation-library-write", execute) : execute();
  }
}
