import assert from "node:assert/strict";
import test from "node:test";
import { createLibraryServer } from "../server/index.mjs";

const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`)));

test("SSE /api/v1/events streams connected, library.changed, and task.changed events and closes cleanly", async (t) => {
  const server = createLibraryServer({ filename: ":memory:" });
  const baseUrl = await listen(server);
  const controller = new AbortController();
  t.after(async () => {
    controller.abort();
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  });

  const res = await fetch(`${baseUrl}/api/v1/events`, { signal: controller.signal });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /text\/event-stream/);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const waitForEvent = async (name) => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (buffer.includes(`event: ${name}\n`)) return;
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
    }
    assert.fail(`Expected SSE event ${name}, got: ${buffer}`);
  };

  await waitForEvent("connected");

  const subRes = await fetch(`${baseUrl}/api/v1/agent/submissions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: "http://127.0.0.1:5173/demo",
      title: "SSE Push Test",
      viewport: { width: 1280, height: 800 },
      annotations: [{ title: "Button clip", priority: "high", body: "Clipped text" }],
    }),
  });
  assert.equal(subRes.status, 200);

  await waitForEvent("library.changed");
  await waitForEvent("task.changed");
});
