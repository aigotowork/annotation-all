import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { chromium } from "playwright";
import { createLibraryServer } from "../../server/index.mjs";

const extension = fileURLToPath(new URL("../../extension/", import.meta.url));
const wait = { timeout: 8000 };

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return server.address().port;
}

async function close(server) {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
}

test("management console supports copy-to-agent Markdown, preview, breadcrumbs, DOM inspector and theme toggle", { timeout: 60000 }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "annotation-console-"));
  const server = createLibraryServer({ filename: join(directory, "library.sqlite") });
  let context;
  t.after(async () => {
    try { await context?.close(); } finally {
      try { await close(server); } finally { await rm(directory, { recursive: true, force: true }); }
    }
  });

  const port = await listen(server);
  const origin = `http://127.0.0.1:${port}`;
  const webURL = `${origin}/library/`;

  // Seed a realistic page-feedback root with an annotation and a DOM element child via the HTTP library contract
  const seedResponse = await fetch(`${origin}/api/v1/library`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": "seed-console-1" },
    body: JSON.stringify({
      operation: "publish",
      args: [{
        kind: "page-feedback",
        data: {
          title: "React 标注练习 · 订单管理",
          url: "http://127.0.0.1:4397/",
          viewport: { width: 1440, height: 900 },
        },
        relations: [{
          kind: "owns",
          localId: "1",
          resource: {
            kind: "annotation",
            data: { title: "状态间距问题", body: "状态标签与操作按钮间距太小" },
            relations: [
              {
                kind: "owns",
                localId: "1",
                resource: {
                  kind: "dom-element",
                  data: {
                    url: "http://127.0.0.1:4397/",
                    locators: [{ strategy: "css", value: "table.orders > tbody > tr:first-child .status" }],
                    observed: { tag: "span", textExcerpt: "待发货", rect: { x: 120, y: 200, width: 60, height: 24 } },
                    component: {
                      name: "OrderStatus",
                      componentPath: ["OrdersPage", "OrderTable", "OrderRow", "OrderStatus"],
                      source: "examples/react/orders.jsx:88:12",
                    },
                  },
                  relations: [],
                },
              },
              { kind: "annotates", target: { rootId: "100", localPath: ["1", "1"] } },
            ],
          },
        }],
      }],
    }),
  });
  assert.equal(seedResponse.status, 200);
  const { value: seeded } = await seedResponse.json();
  const rootId = seeded.address.rootId;

  context = await chromium.launchPersistentContext(join(directory, "profile"), {
    channel: "chromium",
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  context.setDefaultTimeout(wait.timeout);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });

  const page = await context.newPage();
  await page.goto(webURL);
  await page.getByText("状态标签与操作按钮间距太小", { exact: false }).first().waitFor(wait);
  await page.getByRole("searchbox").fill(`#${rootId}`);
  await page.locator(".catalog-item").waitFor(wait);
  await page.getByRole("searchbox").fill("");
  await page.getByRole("button", {name:"发送给 Agent"}).click();
  await page.getByRole("button", {name:"确认发送"}).click();
  await page.getByRole("alert").filter({hasText:"未配置 Agent"}).waitFor(wait);
  await page.getByRole("button", {name:"取消", exact:true}).click();
  await page.getByRole("button", { name: "标为已处理" }).click();
  await page.reload();
  await page.locator(".review-toggle[aria-pressed=true]").waitFor(wait);
  await page.getByRole("button", {name:"待处理", exact:true}).click();
  await page.getByText("无匹配素材").waitFor(wait);
  await page.locator(".queue-context").filter({hasText:`#${rootId}`}).waitFor(wait);
  await page.locator(".queue-tabs").getByText("已处理").click();
  await page.locator(".catalog-item").waitFor(wait);
  await page.getByRole("button", {name:"素材工具"}).click();
  await page.getByRole("button", {name:"导入文件或图片"}).waitFor(wait);
  await page.keyboard.press("Escape");

  // 1. Verify explicit theme-matched canvas background (fixes white-on-white bug)
  const initialTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  assert.ok(initialTheme === "dark" || initialTheme === "light");
  const canvasBg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  assert.equal(canvasBg, initialTheme === "dark" ? "rgb(20, 21, 24)" : "rgb(243, 244, 246)");

  // 2. Verify primary "复制反馈" button copies full Agent Markdown
  await page.getByRole("button", { name: "复制反馈", exact: true }).click();
  await page.getByRole("status").filter({ hasText: `已复制 #${rootId} 的 Markdown 反馈` }).first().waitFor(wait);
  const copiedRootMd = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(copiedRootMd, /Page Feedback: http:\/\/127\.0\.0\.1:4397\//);
  assert.match(copiedRootMd, /\*\*Feedback:\*\* 状态标签与操作按钮间距太小/);
  assert.match(copiedRootMd, /table\.orders > tbody > tr:first-child \.status/);

  // 3. Verify Markdown Preview panel opens and shows the formatted Markdown
  await page.getByRole("button", { name: "预览 Markdown", exact: true }).click();
  await page.getByRole("region", { name: "Markdown 反馈预览" }).waitFor(wait);
  const previewText = await page.locator(".markdown-preview-code").textContent();
  assert.equal(previewText, copiedRootMd);

  // 4. Verify per-child quick copy button on page-feedback child row
  await page.getByRole("button", { name: `复制 ${rootId}.1 的 Markdown 反馈`, exact: true }).click();
  await page.getByRole("status").filter({ hasText: `已复制 #${rootId}.1 的 Markdown 反馈` }).first().waitFor(wait);
  const copiedChildMd = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(copiedChildMd, /状态标签与操作按钮间距太小/);

  // 5. Open child annotation -> verify breadcrumbs & open DOM element inspector
  await page.getByRole("button", { name: new RegExp(`^${rootId}\\.1 ·`) }).click();
  await page.waitForURL(`${webURL}#${rootId}.1`);
  await page.getByRole("navigation", { name: "素材层级导航" }).waitFor(wait);
  await page.getByRole("button", { name: `返回 #${rootId}` }).waitFor(wait);

  // Navigate into DOM element child (#rootId.1.1)
  await page.getByRole("button", { name: new RegExp(`^${rootId}\\.1\\.1 ·`) }).click();
  await page.waitForURL(`${webURL}#${rootId}.1.1`);
  await page.getByText("元素摘要", { exact: true }).waitFor(wait);
  await page.getByText("OrdersPage → OrderTable → OrderRow → OrderStatus").waitFor(wait);

  // Copy CSS selector directly from DOM inspector
  await page.getByRole("button", { name: "复制CSS 选择器", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "已复制CSS 选择器" }).first().waitFor(wait);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "table.orders > tbody > tr:first-child .status");

  // 6. Verify breadcrumb back navigation returns to parent annotation
  await page.getByRole("button", { name: `返回 #${rootId}.1` }).click();
  await page.waitForURL(`${webURL}#${rootId}.1`);

  // 7. Verify theme toggle switches document canvas between dark and light themes
  const toggleName = initialTheme === "dark" ? "切换到浅色主题" : "切换到深色主题";
  await page.getByRole("button", { name: toggleName, exact: true }).click();
  const toggledBg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  assert.equal(toggledBg, initialTheme === "dark" ? "rgb(243, 244, 246)" : "rgb(20, 21, 24)");
  await page.setViewportSize({ width:390, height:844 });
  await page.goto(webURL);
  await page.getByRole("searchbox").fill("订单");
  await page.locator(".catalog-item").click();
  await page.locator(".feedback-item-open").waitFor(wait);
  assert.equal(await page.locator(".reader").evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await page.getByRole("button", {name:"收件箱", exact:true}).click();
  assert.equal(await page.getByRole("searchbox").inputValue(), "订单");
});
