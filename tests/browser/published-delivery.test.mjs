import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { chromium } from "playwright";
import { createLibraryServer } from "../../server/index.mjs";
import { connectLibrary } from "../../extension/application/library-client.js";
import { httpLibraryTransport } from "../../extension/infrastructure/server-library.js";

test("extension delivery waits for sync and returns the server receipt, never an offline acknowledgement", async t => {
  const server = createLibraryServer({ filename: ":memory:", token: "test-agent" });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const profile = await mkdtemp(join(tmpdir(), "annotation-delivery-"));
  const path = process.env.ANNOTATION_TEST_EXTENSION || fileURLToPath(new URL("../../extension/", import.meta.url));
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium", args: [`--disable-extensions-except=${path}`, `--load-extension=${path}`],
  });
  t.after(async () => {
    await context.close();
    if (server.listening) server.close();
    await rm(profile, { recursive: true, force: true });
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  await worker.evaluate(annotationServerPort => chrome.storage.local.set({ annotationServerPort }), port);
  const page = await context.newPage();
  await page.goto(new URL("/library/index.html", worker.url()).href);
  const { address, receipt } = await page.evaluate(async () => {
    const { BrowserLibrary } = await import("/infrastructure/browser-library.js");
    const { library } = new BrowserLibrary(chrome.runtime);
    const observation = await library.publish({ kind: "annotation", data: { body: "From extension" } });
    const sharing = { images: false, react: false };
    const preview = await observation.previewSubmission(sharing);
    if (!preview.markdown.includes("From extension")) throw new Error("Unexpected preview");
    return { address: observation.address, receipt: await observation.submit(sharing) };
  });
  const remote = connectLibrary(httpLibraryTransport({ endpoint: `http://127.0.0.1:${port}/api/v1/library` }));
  const observed = await remote.resource(address).open();
  assert.ok(receipt.id);
  assert.deepEqual(await observed.delivery(), receipt);
  await new Promise(resolve => server.close(resolve));
  const outcome = await page.evaluate(async address => {
    const { BrowserLibrary } = await import("/infrastructure/browser-library.js");
    const observation = await new BrowserLibrary(chrome.runtime).library.resource(address).open();
    try { return await observation.submit({ images: false, react: false }); }
    catch (error) { return error.code; }
  }, address);
  assert.equal(outcome, "TRANSPORT_UNAVAILABLE");
});
