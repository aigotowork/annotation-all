import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createLibraryServer } from "../../server/index.mjs";

test("paste and drop evidence in the library, restore the draft and edit without extra roots", async t => {
  const server = createLibraryServer({ filename: ":memory:" });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ channel: "chromium" });
  t.after(async () => {
    await browser.close();
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const button = name => page.getByRole("button", { name, exact: true });
  await page.goto(`${origin}/library/`);
  await button("新建批注").first().click();
  const body = page.getByLabel("批注正文");
  await body.fill("Checkout");
  await body.evaluate(async field => {
    const canvas = document.createElement("canvas");
    const blob = await new Promise(resolve => canvas.toBlob(resolve));
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([blob], "screen.png", { type: "image/png" }));
    field.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  });
  await page.getByRole("img", { name: "screen.png" }).waitFor();
  const thumbnail = await page.getByRole("img", { name: "screen.png" }).boundingBox();
  assert.ok(thumbnail.width > 0 && thumbnail.width <= 80 && thumbnail.height <= 64, "pasted evidence is a thumbnail, not a full-size screenshot");
  await button("新建批注").first().click();
  await button("发布").click();
  await page.waitForURL("**/#100");
  await body.evaluate(field => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(["log"], "trace.txt", { type: "text/plain" }));
    field.dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true, cancelable: true }));
  });
  await button("上移 trace.txt").click();
  const receipt = page.waitForResponse(response => response.request().postDataJSON()?.operation === "save");
  await button("保存").click();
  assert.ok((await receipt).ok());
  await page.reload();
  await button("下移 trace.txt").waitFor();
  assert.equal(await body.inputValue(), "Checkout");
  const call = async (operation, args) => (await (await fetch(`${origin}/api/v1/library`, { method: "POST",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation, args }) })).json()).value;
  const rows = await call("search", []);
  assert.equal(rows.length, 1);
  const markdown = await call("format", [rows[0].address]);
  assert.match(markdown, /100\.2\.txt.*100\.1\.png/s);
  assert.equal(await (await fetch(`${origin}/api/v1/library/resources/100.2.txt`)).text(), "log");
});
