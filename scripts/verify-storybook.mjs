import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.STORYBOOK_URL ?? "http://127.0.0.1:6012";
const browser = await chromium.launch({ headless: true, channel: process.env.STORYBOOK_BROWSER_CHANNEL || "chromium" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));
const story = async id => {
  await page.goto(`${base}/iframe.html?id=${id}&viewMode=story&globals=canvasChrome:inspect;interactionPlayback:manual`);
  await page.locator("#storybook-root").waitFor({ state: "attached" });
};
try {
  await story("01-design-system-comparisonboard--states-and-styles");
  const shadow = page.getByRole("checkbox", { name: "Shadow checked switch" });
  await shadow.waitFor({ state: "attached" });
  const color = () => shadow.evaluate(input => getComputedStyle(input.parentElement).backgroundColor);
  assert.equal(await color(), "rgb(96, 165, 250)");
  await page.getByLabel("Accent token").fill("#16754b");
  await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-shadow-switch]").shadowRoot.querySelector("input").parentElement).backgroundColor === "rgb(22, 117, 75)");
  await page.getByRole("slider", { name: "Panel radius token" }).fill("20");
  assert.equal(await page.locator(".comparison-surface").first().evaluate(node => getComputedStyle(node).borderRadius), "20px");
  await page.getByRole("button", { name: "Reset tokens" }).click();
  await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-shadow-switch]").shadowRoot.querySelector("input").parentElement).backgroundColor === "rgb(96, 165, 250)");
  assert.equal(await page.locator(".comparison-surface").first().evaluate(node => getComputedStyle(node).borderRadius), "10px");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator(".comparison-grid").evaluate(node => getComputedStyle(node).gridTemplateColumns.split(" ").length), 1);
  await page.screenshot({ path: `${process.env.TMPDIR ?? "/tmp/"}annotation-board-narrow.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await story("02-overlay-components-resourcelibrary--error-recovery");
  await page.getByRole("button", { name: "重试" }).click();
  await page.getByText("OrderRow · src/orders/OrderRow.tsx:24").waitFor();
  await page.getByRole("button", { name: /查看内部/ }).click();
  await page.getByText("订单状态批注", { exact: true }).waitFor();
  await page.getByRole("button", { name: "返回目录" }).click();
  await page.getByRole("searchbox").waitFor();
  await story("02-overlay-components-resourcelibrary--conflict-recovery");
  await page.getByRole("button", { name: "继续编辑", exact: true }).click();
  await page.getByText("本地旧草稿", { exact: true }).waitFor();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByText("素材已保存 · fixture only").waitFor();
  await story("02-overlay-components-imageeditor--existing-marks");
  await page.getByRole("button", { name: "完成反馈" }).waitFor({ state: "visible" });
  await page.waitForFunction(button => !button.disabled,
    await page.getByRole("button", { name: "完成反馈" }).elementHandle());
  await page.getByRole("button", { name: "图片文字", exact: true }).click();
  await page.getByRole("button", { name: "关闭截图编辑" }).click();
  await page.getByText("已关闭截图编辑").waitFor();
  await story("02-overlay-components-imageeditor--decode-error");
  await page.getByRole("heading", { name: "图片无法打开" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "完成反馈" }).isEnabled(), false);
  assert.deepEqual(errors, []);
  console.log("PASS: canonical shadow token change/reset, radius/reset, narrow board, trusted catalog retry/drill/return, conflict/save, native image tools/close/decode error; no page errors");
} finally {
  await browser.close();
}
