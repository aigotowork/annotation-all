import { LibraryCallError } from "../application/library-contract.js";
import { randomId } from "../domain/random-id.js";

export function httpLibraryTransport({ endpoint = "http://127.0.0.1:4400/api/v1/library", timeout = 10000 }) {
  return async (call, { write }, key = write ? randomId() : undefined) => {
    const body = JSON.stringify(call);
    const headers = { "Content-Type": "application/json" };
    if (write) headers["Idempotency-Key"] = key;
    const send = async () => {
      const response = await fetch(endpoint, {
        method: "POST", headers, body, signal: AbortSignal.timeout(timeout), redirect: "error",
      });
      const payload = await response.json();
      if (response.ok ? !Object.hasOwn(payload, "value") : typeof payload?.error?.code !== "string") {
        throw new Error("无效的素材服务器响应");
      }
      return { ok: response.ok, payload };
    };
    let result;
    try { result = await send(); }
    catch {
      try { result = await send(); }
      catch {
        throw new LibraryCallError(write ? "WRITE_OUTCOME_UNKNOWN" : "TRANSPORT_UNAVAILABLE",
          write ? "服务器未确认写入结果；恢复连接后可确认原操作" : "无法连接素材服务器");
      }
    }
    if (!result.ok) throw new LibraryCallError(result.payload.error.code, result.payload.error.message ?? "素材服务器请求失败");
    return result.payload.value;
  };
}
