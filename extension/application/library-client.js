import { ResourceAddress } from "../domain/resource-address.js";
import { dispatchLibrary, LibraryCallError, libraryCommand, libraryContract } from "./library-contract.js";

export function connectLibrary(transport) {
  const observations = new WeakMap();

  function methods(group, context) {
    return Object.fromEntries(Object.entries(libraryContract[group]).map(([name, command]) => [name, async (...input) => {
      const args = command.bind(context, input);
      while (args.length && args.at(-1) === undefined) args.pop();
      const call = { operation: command.wireName, args };
      libraryCommand(call);
      const result = await transport(call, command);
      return command.observed && result.state !== "missing" ? observed(result) : result;
    }]));
  }

  function resource(value) {
    const address = ResourceAddress.from(value);
    return Object.freeze({ address, ...methods("resource", { address }) });
  }

  function observed(snapshot) {
    const handle = resource(snapshot.address);
    const { stamp } = snapshot;
    if (typeof stamp !== "string" || !stamp.length) throw new LibraryCallError("BAD_REQUEST", "缺少已读取的素材版本");
    const version = { address: handle.address, stamp };
    const object = Object.freeze({ ...handle, state: "available", snapshot, ...methods("observed", {
      ...version,
      observe(target) {
        const destination = observations.get(target);
        if (!destination) throw new LibraryCallError("BAD_REQUEST", "请使用同一素材库已打开的目标素材");
        return destination;
      },
    }) });
    observations.set(object, version);
    return object;
  }

  return Object.freeze({
    ...methods("library"), resource,
    draft: (key) => methods("draft", { key }),
  });
}

export const inProcessLibraryTransport = (library) => (call, command) => dispatchLibrary(library, call, command);
