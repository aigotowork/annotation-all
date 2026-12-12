import { LibraryCallError } from "./library-contract.js";

// The authority advances one sequence for both direct writes and replica ranges.
export class RootNumbers {
  static async reserve(records, count = 1) {
    const first = (await records.setting("root-number") ?? 99) + 1;
    const last = first + count - 1;
    if (!Number.isSafeInteger(last)) throw new Error("素材编号已用尽");
    await records.setting("root-number", last);
    return { first, last };
  }

  static async local(records) {
    const ranges = await records.setting("root-ranges") ?? [];
    const [range, ...remaining] = ranges;
    if (!range) throw new LibraryCallError("NUMBERS_UNAVAILABLE", "没有可用的素材编号。草稿已保留，连接素材库后可发布。");
    const { first, last } = range;
    await records.setting("root-ranges", first === last ? remaining : [{ first: first + 1, last }, ...remaining]);
    return String(first);
  }
}
