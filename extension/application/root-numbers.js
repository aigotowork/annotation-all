// Keep offline addresses separate from the server sequence and within safe integers.
const offlineStart = 2 ** 52;
const blockSize = 2 ** 16;

function offlineBlock(replicaId) {
  let hash = 0n;
  for (const char of replicaId) hash = (hash * 131n + BigInt(char.charCodeAt(0))) % (2n ** 36n);
  return offlineStart + Number(hash) * blockSize;
}

// The authority advances one sequence for both direct writes and replica ranges.
export class RootNumbers {
  static async reserve(records, count = 1) {
    const first = (await records.setting("root-number") ?? 99) + 1;
    const last = first + count - 1;
    if (!Number.isSafeInteger(last) || last >= offlineStart) throw new Error("素材编号已用尽");
    await records.setting("root-number", last);
    return { first, last };
  }

  static async local(records) {
    const ranges = await records.setting("root-ranges") ?? [];
    const [range, ...remaining] = ranges;
    if (!range) {
      const index = await records.setting("offline-root-index") ?? 0;
      if (index >= blockSize) throw new Error("离线编号已用尽，请连接本机素材库以获取新编号");
      const first = offlineBlock(await records.setting("replica-id"));
      await records.setting("offline-root-index", index + 1);
      return String(first + index);
    }
    const { first, last } = range;
    await records.setting("root-ranges", first === last ? remaining : [{ first: first + 1, last }, ...remaining]);
    return String(first);
  }

  static ownsOffline(replicaId, number) {
    if (number < offlineStart) return false;
    const first = offlineBlock(replicaId);
    return number >= first && number < first + blockSize;
  }
}
