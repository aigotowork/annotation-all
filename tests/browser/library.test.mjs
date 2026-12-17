import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { chromium } from "playwright";
import { build } from "esbuild";
import { DatabaseSync } from "node:sqlite";
import { createLibraryServer } from "../../server/index.mjs";

const fixture = new URL("../../examples/index.html", import.meta.url);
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

class LibraryFixture {
  constructor(directory) {
    this.filename = join(directory, "library.sqlite");
    this.droppedWrites = [];
    this.droppedSyncs = [];
    this.gateway = createServer((request, response) => {
      void this.handle(request, response).catch(() => response.destroy());
    });
    this.reactPage = build({ entryPoints: [fileURLToPath(new URL("react-page.jsx", import.meta.url))],
      bundle: true, write: false, keepNames: true, jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' } });
  }

  async start() {
    this.server = createLibraryServer({ filename: this.filename });
    this.port = await listen(this.server);
    if (!this.gateway.listening) this.gatewayPort = await listen(this.gateway);
  }

  async stop() { await close(this.server); }

  submissions() {
    const db = new DatabaseSync(this.filename, { readOnly: true });
    try {
      return db.prepare("SELECT s.id, json_extract(s.snapshot, '$.rootId') AS rootId, json_extract(s.snapshot, '$.stamp') AS stamp, t.token FROM submissions s LEFT JOIN agent_tasks t ON t.submission_id = s.id ORDER BY s.rowid").all();
    } finally { db.close(); }
  }

  async taskRead(token) {
    const response = await fetch(`http://127.0.0.1:${this.port}/api/v1/agent/tasks/${token}`);
    assert.equal(response.status, 200);
    return (await response.json()).value;
  }

  async taskUpdate(token, body) {
    const db = new DatabaseSync(this.filename);
    try { db.prepare("UPDATE agent_tasks SET status='dispatched' WHERE token=? AND status='unbound'").run(token); }
    finally { db.close(); }
    const response = await fetch(`http://127.0.0.1:${this.port}/api/v1/agent/tasks/${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    assert.equal(response.status, 200);
    return (await response.json()).value;
  }

  async handle(request, response) {
    if (request.method === "GET" && request.url === "/react-order-list") {
      const result = await this.reactPage;
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(`<!doctype html><title>React orders</title><main id="react-root"></main><aside id="portal"></aside><script>${result.outputFiles[0].text}</script>`);
      return;
    }
    if (request.method === "GET" && ["/", "/second"].includes(request.url)) {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(await readFile(fixture));
      return;
    }
    if (request.method === "GET") {
      const result = await fetch(`http://127.0.0.1:${this.port}${request.url}`);
      response.writeHead(result.status, Object.fromEntries(result.headers)).end(Buffer.from(await result.arrayBuffer()));
      return;
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const call = JSON.parse(body);
    assert.ok(this.server.listening);
    if (this.pauseReplication && ["replicaIdentity", "replicaState", "applyReplicaChange"].includes(call.operation)) {
      response.destroy();
      return;
    }
    const result = await fetch(`http://127.0.0.1:${this.port}${request.url}`, {
      method: request.method, body,
      headers: {
        "Content-Type": "application/json",
        ...(request.headers["idempotency-key"] && { "Idempotency-Key": request.headers["idempotency-key"] }),
      },
    });
    const payload = await result.text();
    if (this.dropSync && call.operation === "applyReplicaChange" && result.ok) {
      this.droppedSyncs.push(request.headers["idempotency-key"]);
      response.destroy();
      return;
    }
    if (this.dropPublication && call.operation === "publish" && result.ok) {
      this.droppedWrites.push(request.headers["idempotency-key"]);
      response.destroy();
      return;
    }
    response.writeHead(result.status, { "Content-Type": "application/json" }).end(payload);
  }

  async dispose() { await Promise.all([this.stop(), close(this.gateway)]); }
}

class Workspace {
  constructor(page) { this.page = page; }
  button(name) { return this.page.getByRole("button", { name, exact: true }); }
  get editor() { return this.page.locator(".editor:not([inert])"); }
  get body() { return this.editor.getByRole("textbox", { name: "批注正文", exact: true }).first(); }
  status(text) { return this.page.getByRole("status").filter({ hasText: text }).first().waitFor(wait); }

  async publish(body) {
    await this.button("新建批注").click();
    await this.body.fill(body);
    await this.button("发布").click();
    await this.status("已发布");
    return this.page.url();
  }

  async export(name) {
    let action = this.button(name);
    if (await action.count() === 0) {
      await this.button("更多操作").click();
      action = this.page.getByRole("menuitem", { name, exact: true });
    }
    const [download] = await Promise.all([this.page.waitForEvent("download"), action.click()]);
    return JSON.parse(await readFile(await download.path(), "utf8"));
  }
}

test("fresh install: annotate, copy, save and reopen without a server, then sync", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "annotation-first-"));
  const fixture = new LibraryFixture(directory);
  const path = process.env.ANNOTATION_TEST_EXTENSION || extension;
  const context = await chromium.launchPersistentContext(join(directory, "profile"), {
    channel: "chromium", args: [`--disable-extensions-except=${path}`, `--load-extension=${path}`],
  });
  t.after(async () => {
    await context.close();
    await fixture.dispose();
    await rm(directory, { recursive: true, force: true });
  });
  context.setDefaultTimeout(wait.timeout);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const id = new URL(worker.url()).host;
  const port = await listen(fixture.gateway);
  await worker.evaluate((annotationServerPort) => chrome.storage.local.set({ annotationServerPort }), port);
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.bringToFront();
  const cdp = await context.browser().newBrowserCDPSession();
  const filter = [{ type: "tab" }];
  await cdp.send("Target.setDiscoverTargets", { discover: true, filter });
  const { targetInfos } = await cdp.send("Target.getTargets", { filter });
  const target = targetInfos.find(({ url }) => url === page.url());
  await cdp.send("Extensions.triggerAction", { id, targetId: target.targetId });
  const overlay = new PageOverlay(page, await context.newCDPSession(page));
  await overlay.control(/查看全部页面批注|没有可用的素材编号/, false);
  const { nodes } = await overlay.session.send("Accessibility.getFullAXTree");
  const label = nodes.find(node => /查看全部页面批注|没有可用的素材编号/.test(node.name?.value))?.name.value;
  assert.match(label, /查看全部页面批注 #\d+/);
  const number = label.match(/#\d+/)[0];
  const heading = await page.locator("h1").first().boundingBox();
  await page.mouse.click(heading.x + 20, heading.y + 10);
  await overlay.control("添加评论");
  await page.keyboard.insertText("First offline note");
  await overlay.control("保存评论");
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(page.url()).origin });
  await overlay.control("复制反馈");
  await overlay.control(/^已复制本地/, false);
  const markdown = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(markdown, /First offline note/);
  assert.doesNotMatch(markdown, /\/api\/v1\/library/);
  const library = await overlay.finishAndOpen(context);
  await library.waitForURL(`chrome-extension://${id}/library/index.html${number}`);
  await library.reload();
  const local = new Workspace(library);
  assert.match(JSON.stringify(await local.export("导出")), /First offline note/);
  await fixture.start();
  await local.button("立即同步").click();
  await local.status("已检查同步队列");
  const web = await context.newPage();
  await web.goto(`http://127.0.0.1:${port}/library/${number}`);
  assert.match(JSON.stringify(await new Workspace(web).export("导出")), /First offline note/);
});

test("settings activate only the selected origin, preserve pause and stop after removal", async t => {
  const directory = await mkdtemp(join(tmpdir(), "annotation-auto-"));
  const fixture = new LibraryFixture(directory);
  await fixture.start();
  const context = await chromium.launchPersistentContext(join(directory, "profile"), {
    channel: "chromium", args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  t.after(async () => { await context.close(); await fixture.dispose(); await rm(directory, { recursive: true, force: true }); });
  context.setDefaultTimeout(wait.timeout);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const options = await context.newPage();
  await options.goto(`chrome-extension://${new URL(worker.url()).host}/options.html`);
  await options.getByLabel("端口").fill(String(fixture.port));
  await options.getByRole("button", { name: "保存", exact: true }).click();
  await options.getByText(/已保存服务器端口/).waitFor();
  const origin = `http://127.0.0.1:${fixture.gatewayPort}`;
  const page = await context.newPage();
  await page.goto(origin);
  const overlay = new PageOverlay(page, await context.newCDPSession(page));
  const add = async () => {
    await options.getByLabel("网站", { exact: true }).fill(origin);
    await options.getByRole("button", { name: "添加网站" }).click();
    await options.getByText(origin, { exact: true }).waitFor();
  };
  await add();
  await overlay.control("正在批注，点击暂停", false);
  await page.reload();
  await overlay.control("正在批注，点击暂停", false);
  assert.equal(await page.evaluate(() => window.annotation.session.state.active), true);
  const { nodes } = await overlay.session.send("Accessibility.getFullAXTree");
  assert.equal(nodes.filter(node => !node.ignored && node.name?.value === "正在批注，点击暂停").length, 1);
  await page.bringToFront();
  await overlay.control("可见区域截图");
  await overlay.control("截图已加入页面反馈", false);
  assert.deepEqual(await page.evaluate(async () => {
    const { screenshot, viewport } = window.annotation.images.result;
    const image = new Image();
    image.src = screenshot.dataUrl;
    await image.decode();
    return [window.annotation.images.items.length, screenshot.mimeType,
      image.naturalWidth === viewport.width * devicePixelRatio,
      image.naturalHeight === viewport.height * devicePixelRatio];
  }), [1, "image/png", true, true]);
  const other = await context.newPage();
  await other.goto(`http://127.0.0.1:${fixture.port}/library/`);
  await other.getByRole("searchbox").waitFor();
  assert.equal(await other.evaluate(() => typeof window.annotation), "undefined");
  await page.bringToFront();
  await overlay.control("正在批注，点击暂停");
  await options.reload();
  await add();
  await options.getByText("该网站已启用").waitFor();
  assert.equal(await page.evaluate(() => window.annotation.session.state.paused), true);
  await options.getByRole("button", { name: `移除 ${origin}` }).click();
  await options.getByText("已移除网站，刷新已打开的页面即可退出标注。").waitFor();
  await page.goto(`${origin}/second`);
  await options.reload();
  await options.getByText("尚未添加网站").waitFor();
  assert.equal(await page.evaluate(() => typeof window.annotation), "undefined");
});

class PageOverlay {
  constructor(page, session) { this.page = page; this.session = session; }

  async box(name) {
    const { nodes } = await this.session.send("Accessibility.getFullAXTree");
    const node = nodes.find((node) => !node.ignored && node.name?.value === name);
    assert.ok(node, `Overlay control not found: ${name}`);
    const { model: { content } } = await this.session.send("DOM.getBoxModel", { backendNodeId: node.backendDOMNodeId });
    return { x: content[0], y: content[1], width: content[2] - content[0], height: content[5] - content[1] };
  }

  async expectNoticeToExpire(text) {
    const deadline = Date.now() + 3000;
    do {
      const { nodes } = await this.session.send("Accessibility.getFullAXTree");
      if (!nodes.some((node) => !node.ignored && node.name?.value === text)) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    } while (Date.now() < deadline);
    assert.fail(`Overlay notice did not expire: ${text}`);
  }

  async finishAndOpen(context) {
    const url = this.page.url();
    const tabCount = context.pages().length;
    await this.control("正在批注，点击暂停");
    await this.control("完成并保存批注");
    await this.control("保存全部页面");
    await this.control("打开素材库", false);
    await this.control("正在批注，点击暂停", false);
    assert.deepEqual(await this.page.evaluate(() => ({ active: window.annotation.session.state.active,
      notes: window.annotation.feedback.list(), screenshots: window.annotation.images.items })),
    { active: true, notes: [], screenshots: [] });
    assert.equal(context.pages().length, tabCount, "Ending the session never opens the library");
    assert.equal(this.page.url(), url);
    const [library] = await Promise.all([context.waitForEvent("page"), this.control("打开素材库")]);
    return library;
  }

  async control(name, click = true) {
    // The extension uses a closed shadow root. Accessibility names locate real controls.
    const deadline = Date.now() + wait.timeout;
    do {
      const { nodes } = await this.session.send("Accessibility.getFullAXTree");
      const candidates = nodes.filter((node) => !node.ignored && node.backendDOMNodeId &&
        (!click || !node.properties?.some(({ name, value }) => name === "disabled" && value.value)) && (
        typeof name === "string" ? node.name?.value === name : name.test(node.name?.value ?? "")));
      const node = candidates.find(node => ["button", "checkbox", "menuitem", "DisclosureTriangle", "tab", "textbox"].includes(node.role?.value)) ?? candidates[0];
      if (node) {
        if (click) {
          const { model: { content } } = await this.session.send("DOM.getBoxModel", { backendNodeId: node.backendDOMNodeId });
          await this.page.mouse.click((content[0] + content[4]) / 2, (content[1] + content[5]) / 2);
        }
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 75));
    } while (Date.now() < deadline);
    throw new Error(`Overlay control not found: ${name}`);
  }
}

test("unpacked extension saves, reopens, reconciles and recovers feedback", { timeout: 95000 }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "annotation-browser-"));
  const fixture = new LibraryFixture(directory);
  let context;
  t.after(async () => {
    try { await context?.close(); } finally {
      try { await fixture.dispose(); } finally { await rm(directory, { recursive: true, force: true }); }
    }
  });
  await fixture.start();
  context = await chromium.launchPersistentContext(join(directory, "profile"), {
    channel: "chromium", args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  context.setDefaultTimeout(wait.timeout);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const id = new URL(worker.url()).host;
  const libraryURL = `chrome-extension://${id}/library/index.html`;
  const webURL = `http://127.0.0.1:${fixture.gatewayPort}/library/`;
  const settings = await context.newPage();
  await settings.goto(`chrome-extension://${id}/options.html`);
  fixture.dropSync = true;
  await settings.getByLabel("端口").fill(String(fixture.gatewayPort));
  await settings.getByRole("button", { name: "保存" }).click();
  await settings.getByRole("status").filter({ hasText: "已保存服务器端口" }).waitFor();
  await settings.close();
  const work = new Workspace(await context.newPage());
  await work.page.goto(libraryURL);
  const firstPublication = await work.publish("Local publication with lost sync confirmation");
  const firstHash = new URL(firstPublication).hash;
  assert.match(firstHash, /^#[1-9]\d{2,}$/);
  const snapshot = await work.export("导出");
  await work.status(/待同步/);
  await work.button("立即同步").click();
  await work.status("已存到插件，等待服务器同步");
  assert.ok(fixture.droppedSyncs.length >= 2);
  assert.equal(new Set(fixture.droppedSyncs).size, 1);
  await fixture.stop();
  fixture.dropSync = false;
  await fixture.start();
  await worker.evaluate(() => chrome.alarms.create("annotation-library-sync", { when: Date.now() + 500 }));
  const copiedPage = await context.newPage();
  const copied = new Workspace(copiedPage);
  await copiedPage.goto(webURL + firstHash);
  assert.equal(await copied.body.inputValue(), "Local publication with lost sync confirmation");
  assert.deepEqual(await copied.export("导出"), snapshot);
  await copied.body.fill("Edited on the web");
  await copied.button("保存").click();
  await copied.status("已保存");
  await work.button("立即同步").click();
  await work.status("已检查同步队列");
  assert.equal(await work.body.inputValue(), "Edited on the web");
  await copiedPage.close();
  await work.page.goto(libraryURL);
  const local = await work.publish("Local draft baseline");
  await work.body.fill("Local restored draft");
  await work.button("新建批注").click(); // Navigation waits for the current draft write.
  await work.page.goto(local);
  await work.status("已恢复草稿");
  assert.equal(await work.body.inputValue(), "Local restored draft");

  await work.page.goto(webURL);
  await work.publish("Reference owner");
  await work.button("更多操作").click();
  await work.page.getByRole("menuitem", { name: "为此素材添加批注", exact: true }).click();
  await work.body.fill("Nested reference");
  await work.button("保存").click();
  await work.status("已保存");

  const webPage = await context.newPage();
  await webPage.goto(webURL);
  const catalogEntry = webPage.getByRole("button", { name: /Reference owner/ }).first();
  const entryBox = await catalogEntry.boundingBox();
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${fixture.gatewayPort}/`);
  const cdp = await context.browser().newBrowserCDPSession();
  const filter = [{ type: "tab" }];
  await cdp.send("Target.setDiscoverTargets", { discover: true, filter });
  const { targetInfos } = await cdp.send("Target.getTargets", { filter });
  const webTarget = targetInfos.find(({ url }) => url === webPage.url());
  await webPage.bringToFront();
  await cdp.send("Extensions.triggerAction", { id, targetId: webTarget.targetId });
  const webOverlay = new PageOverlay(webPage, await context.newCDPSession(webPage));
  await webOverlay.control("正在批注，点击暂停", false);
  const { nodes: selectingControls } = await webOverlay.session.send("Accessibility.getFullAXTree");
  assert.ok(!selectingControls.some((node) => !node.ignored && node.name?.value === "打开素材库"));
  await webPage.evaluate(() => window.annotation.toolbar.setStructure(true));
  await webPage.mouse.click(entryBox.x + entryBox.width / 2, entryBox.y + entryBox.height / 2);
  const inspected = await webPage.evaluate(() => window.annotation.structure.state);
  assert.ok(inspected.active && inspected.components.length);
  await webPage.evaluate((id) => window.annotation.structure.focus(id), inspected.components.at(-1).id);
  assert.deepEqual(await webPage.evaluate(() => window.annotation.structure.state.components), inspected.components.slice(-1));
  await webPage.evaluate(() => window.annotation.structure.returnToFullPath());
  await webPage.evaluate(() => window.annotation.structure.annotate());
  const [startedNote] = await webPage.evaluate(() => window.annotation.feedback.list());
  assert.equal(startedNote.label, 1);
  assert.ok(startedNote.resources[0].component?.componentPath.length, "The real React catalog target has a component path");
  assert.equal(await webPage.evaluate(() => window.annotation.selection.state.location), "matched");
  assert.equal(await webPage.evaluate(() => {
    const { layout } = window.annotation;
    const width = layout.state.properties.width;
    const next = layout.set("width", "200px");
    layout.set("width", width);
    return next.properties.width;
  }), "200px");
  await webOverlay.control(/^标注 1：/, false);
  await webPage.keyboard.insertText("Annotation on the web catalog");
  await webPage.waitForFunction(() => window.annotation.feedback.active.editor.state.resources.some(({ id, diagnostic, details }) =>
    id === "1" && diagnostic?.nodes?.length && details?.computedStyle));
  await webOverlay.control("可见区域截图");
  await webOverlay.control("截图已加入页面反馈", false);
  const [captureNote] = await webPage.evaluate(() => window.annotation.images.result.annotations);
  assert.equal(captureNote.id, startedNote.id);
  assert.equal(captureNote.label, 1);
  assert.equal(captureNote.markers.length, 1);
  const raster = await webPage.evaluate(async () => {
    const { screenshot, annotations: [{ markers: [{ point }] }], viewport } = window.annotation.images.result;
    const bytes = Uint8Array.from(atob(screenshot.dataUrl.split(",")[1]), (character) => character.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: screenshot.mimeType }));
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const x = point.x * image.width / viewport.width;
    const y = point.y * image.width / viewport.width;
    image.close();
    const pixels = context.getImageData(x - 5, y - 5, 10, 10).data;
    return { width: canvas.width, markerVisible: pixels.some((red, index) =>
      index % 4 === 0 && red < 80 && pixels[index + 1] > 100 && pixels[index + 1] < 180 && pixels[index + 2] > 210) };
  });
  assert.equal(raster.markerVisible, true, `The newly created blue marker is present in the captured PNG: ${JSON.stringify(raster)}`);
  await webOverlay.control("复制截图：可见区域截图", false);
  const [png] = await Promise.all([webPage.waitForEvent("download"), webOverlay.control("下载截图：可见区域截图")]);
  assert.equal(png.suggestedFilename(), "annotation-all.png");
  await webOverlay.control("编辑截图：可见区域截图");
  await webOverlay.control("图片文字");
  await webOverlay.control("完成反馈", false);
  const canvas = await webOverlay.box("图片绘制区域");
  const point = { x: Math.round(canvas.x + canvas.width / 3), y: Math.round(canvas.y + canvas.height / 3) };
  await webPage.mouse.click(point.x, point.y);
  await webOverlay.control("应用图片文字", false);
  await webPage.keyboard.insertText("Move this text");
  await webOverlay.control("应用图片文字");
  await webPage.mouse.click(point.x + 5, point.y + 5);
  await webOverlay.control("应用图片文字", false);
  await webPage.keyboard.press("ControlOrMeta+A");
  await webPage.keyboard.insertText("Updated text");
  await webOverlay.control("应用图片文字");
  await webOverlay.control("图形");
  await webOverlay.control("矩形");
  await webPage.mouse.move(point.x + 5, point.y + 5);
  await webPage.mouse.down();
  await webPage.mouse.move(point.x + 55, point.y + 55, { steps: 4 });
  await webPage.mouse.up();
  await webPage.mouse.dblclick(point.x + 55, point.y + 55);
  await webOverlay.control("应用图片文字", false);
  await webOverlay.control("取消图片文字");
  const shape = { x: point.x + 150, y: point.y + 100 };
  const drag = async (x, y, dx, dy) => {
    await webPage.mouse.move(x, y);
    await webPage.mouse.down();
    await webPage.mouse.move(x + dx, y + dy, { steps: 4 });
    await webPage.mouse.up();
  };
  await drag(shape.x, shape.y, 40, 35);
  await webOverlay.control("图片文字");
  await drag(shape.x + 20, shape.y, 35, 25);
  await webOverlay.control("补充说明");
  await webPage.keyboard.insertText("Screenshot review");
  await webOverlay.control("完成反馈");
  await webOverlay.control("保存评论");
  const [webNote] = await webPage.evaluate(() => window.annotation.feedback.list());
  const [screenshot] = await webPage.evaluate(() => window.annotation.images.items);
  assert.equal(webNote.id, startedNote.id);
  assert.deepEqual(screenshot.imageReview.marks.map(({ tool, text }) => ({ tool, text })),
    [{ tool: "text", text: "Updated text" }, { tool: "rect", text: undefined }]);
  const movedShape = screenshot.imageReview.marks[1].points[0];
  assert.ok(Math.abs(movedShape.x * canvas.width / raster.width - (shape.x + 35 - canvas.x)) < 2);
  assert.match(webNote.resources[0].locators.find(({ strategy }) => strategy === "css").value, /^#library >>> /);
  assert.match(webNote.resources[0].observed.textExcerpt, /Reference owner/);
  assert.deepEqual(await webPage.evaluate((id) => window.annotation.feedback.get(id).state, webNote.id), webNote);
  assert.deepEqual(webNote.resources.map(({ kind }) => kind), ["dom-element"]);
  assert.ok(webNote.resources[0].diagnostic.nodes.length);
  assert.equal(Object.hasOwn(webNote.resources[0].details.computedStyle, "animation-delay"), false);
  assert.equal(screenshot.dataUrl, undefined);
  assert.equal(await webPage.evaluate(() => window.annotation.images.result.imageId), screenshot.id);
  const handles = await webPage.evaluate(({ noteId, imageId }) => {
    const session = window.annotation;
    const note = session.feedback.get(noteId);
    const editor = note.open();
    const original = editor.state.comment;
    editor.setComment("Unsaved draft");
    const draft = editor.state.comment;
    const committed = note.state.comment;
    editor.setComment(original);
    const image = session.images.open(imageId);
    window.testImageHandle = image;
    window.testCommentHandle = editor;
    return { draft, committed, sameImage: image === session.images.active,
      sameEditor: note === session.feedback.active && editor === note.editor,
      publicMembers: Object.keys(image).sort() };
  }, { noteId: webNote.id, imageId: screenshot.id });
  assert.deepEqual(handles, { draft: "Unsaved draft", committed: webNote.comment,
    sameImage: true, sameEditor: true, publicMembers: ["cancel", "move", "redo", "save", "setTool", "state", "undo"] });
  await webPage.waitForFunction(() => window.testImageHandle.state.loaded);
  const originalX = await webPage.evaluate(() => {
    const image = window.testImageHandle;
    const x = image.state.marks[0].points[0].x;
    image.move(0, { dx: 12, dy: 0 });
    return x;
  });
  await webOverlay.control("撤销图片批注");
  assert.equal(await webPage.evaluate(() => window.testImageHandle.state.marks[0].points[0].x), originalX);
  const imageStates = await webPage.evaluate(() => {
    const image = window.testImageHandle;
    image.setTool("text");
    const read = () => image.state.marks[0].points[0].x;
    const start = read();
    image.move(0, { dx: 12, dy: 0 });
    const moved = read();
    image.undo();
    const undone = read();
    image.redo();
    const redone = read();
    const tool = image.state.tool;
    image.cancel();
    let closed;
    try { image.undo(); } catch (error) { closed = error.message; }
    return { start, moved, undone, redone, tool, closed };
  });
  assert.deepEqual(imageStates, { start: imageStates.start, moved: imageStates.start + 12,
    undone: imageStates.start, redone: imageStates.start + 12, tool: "text", closed: "此对象已关闭或不属于当前页面会话" });
  await webOverlay.control("编辑截图：可见区域截图", false);
  await webOverlay.control("发送反馈");
  await webOverlay.control(/^已保存并排队发送：/, false);
  const captureTab = context.waitForEvent("page");
  await webOverlay.control("打开素材库");
  const capturePage = await captureTab;
  await capturePage.waitForURL(`${webURL}#*`);
  const captured = await new Workspace(capturePage).export("导出");
  const captureRoot = captured.resources[0].address.rootId;
  assert.equal(captured.resources.find(({ kind }) => kind === "annotation").data.body.trimEnd(), `[${captureRoot}.1.1] Annotation on the web catalog`);
  const targetResource = captured.resources.find(({ kind }) => kind === "dom-element");
  assert.deepEqual(targetResource.address.localPath, ["1", "1"]);
  const evidence = targetResource.data.diagnostic;
  assert.equal(evidence.scope, "target-and-ancestors");
  assert.ok(evidence.nodes.some(({ props }) => props?.type === "object"));
  assert.equal(Object.hasOwn(targetResource.data.details.computedStyle, "animation-delay"), false);
  assert.ok(Array.isArray(targetResource.data.details.classes));
  assert.equal(captured.resources.filter(({ kind }) => kind === "dom-element").length, 1);
  assert.equal(captured.resources.filter(({ kind, data }) => kind === "file" && data.mimeType === "application/json").length, 0);
  assert.ok(captured.resources.some(({ kind, data, address }) => kind === "image" && data.captured &&
    address.localPath.length === 1 && address.localPath[0] === "2"));
  assert.deepEqual(captured.missing, []);
  assert.ok(captured.resources.some(({ data }) => data.body === "Screenshot review"));
  const [imageId] = captured.resources.find(({ kind }) => kind === "image").address.localPath;
  const captureResponse = await fetch(new URL("/api/v1/library", capturePage.url()), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ operation: "format", args: [captured.resources[0].address] }),
  });
  const { value: captureMarkdown } = await captureResponse.json();
  assert.match(captureMarkdown, /^  - \[[\d.]+\] \*\*Feedback:\*\* Screenshot review$/m);
  assert.ok(captureMarkdown.includes(`/${captureRoot}.${imageId}.png)`));
  assert.match(captureMarkdown, /\*\*React:\*\*/);
  assert.doesNotMatch(captureMarkdown, /react-inspection|computedStyle|inlineStyle/);
  assert.doesNotMatch(captureMarkdown, /"omittedNodeIds"/);
  assert.doesNotMatch(captureMarkdown, /^#{4,}/m);
  const [event] = fixture.submissions();
  assert.equal(event.rootId, captureRoot);
  const { submission } = await fixture.taskRead(event.token);
  assert.equal(submission.feedback[0].id, webNote.id);
  assert.equal(submission.attachments.length, 1);
  assert.equal((await fetch(`http://127.0.0.1:${fixture.port}/api/v1/agent/tasks/${event.token}/attachments/${"0".repeat(64)}`)).status, 404);
  const reply = { round: 1, action: "reply", feedbackId: webNote.id, body: "Verified the selected element", requestId: "browser-test-reply" };
  await fixture.taskUpdate(event.token, reply);
  await fixture.taskUpdate(event.token, reply);
  assert.equal((await fixture.taskRead(event.token)).submission.replies.length, 1);
  await capturePage.reload();
  await capturePage.goto(`${webURL}#${captureRoot}.1`);
  await capturePage.getByText(reply.body, { exact: true }).waitFor();
  assert.equal(await webPage.evaluate(() => {
    try { return window.testCommentHandle.state; } catch (error) { return error.message; }
  }), "此对象已关闭或不属于当前页面会话");
  await capturePage.close();
  await webPage.close();

  const reactPage = await context.newPage();
  await reactPage.goto(new URL("/react-order-list", webURL).href);
  await reactPage.getByRole("button", { name: "Second order 5" }).click();
  const secondOrder = reactPage.getByRole("button", { name: "Second order 6" });
  await secondOrder.waitFor();
  const { targetInfos: reactTargets } = await cdp.send("Target.getTargets", { filter });
  await cdp.send("Extensions.triggerAction", { id, targetId: reactTargets.find(({ url }) => url === reactPage.url()).targetId });
  const reactOverlay = new PageOverlay(reactPage, await context.newCDPSession(reactPage));
  await reactOverlay.control("正在批注，点击暂停", false);
  const row = await secondOrder.boundingBox();
  await reactPage.mouse.click(row.x + row.width / 2, row.y + row.height / 2);
  await reactOverlay.control("添加评论");
  const targetSnapshot = await reactPage.evaluate(() => window.annotation.selection.state.resource);
  assert.equal(targetSnapshot.observed.textExcerpt, "Second order 6");
  assert.deepEqual(targetSnapshot.component.componentPath, ["OrderList", "OrderRow"]);
  assert.equal(Object.hasOwn(targetSnapshot.details.computedStyle, "animation-delay"), false);
  assert.ok(targetSnapshot.diagnostic.nodes.length);
  const selectedResources = await reactPage.evaluate(() => window.annotation.feedback.active.state.resources);
  assert.equal(selectedResources.length, 1, "One click captures one resource including DOM and React details");
  await reactOverlay.control("详细信息");
  await reactOverlay.control("关闭预览", false);
  await reactOverlay.control("查看原始 JSON");
  const { nodes: detailsNodes } = await reactOverlay.session.send("Accessibility.getFullAXTree");
  const detailsText = detailsNodes.filter(({ role }) => role?.value === "StaticText").map(({ name }) => name?.value).join("\n");
  assert.match(detailsText, /computedStyle/);
  assert.doesNotMatch(detailsText, /"diagnostic"|"hooks"|"props"/);
  await reactPage.keyboard.press("Escape");
  await reactPage.evaluate(() => window.annotation.session.flush());
  await reactPage.keyboard.press("Escape");
  await reactPage.waitForFunction(() => window.annotation.feedback.active === null);
  const portal = await reactPage.evaluate(() => {
    const note = window.annotation.selection.select("#portal > .order");
    const result = note.state.resources[0];
    note.editor.cancel();
    return result;
  });
  assert.deepEqual(portal.component.componentPath, ["OrderList", "OrderPortal", "OrderRow"]);
  await reactOverlay.control("标注工具");
  await reactOverlay.control("组件结构");
  await reactPage.mouse.move(row.x + row.width / 2, row.y + row.height / 2);
  assert.equal(await reactPage.evaluate(() => window.annotation.structure.state.hovered), "OrderRow");
  await reactPage.mouse.click(row.x + row.width / 2, row.y + row.height / 2);
  const structure = await reactPage.evaluate(() => {
    const handle = window.annotation.structure;
    const list = handle.state.components[0];
    handle.focus(list.id);
    const twoLevels = handle.state.tree;
    handle.setDepth(3);
    return { twoLevels, threeLevels: handle.state.tree };
  });
  assert.deepEqual(structure.twoLevels.map(({ name }) => name), ["OrderList", "OrderRow", "OrderRow", "OrderPortal"]);
  assert.equal(structure.threeLevels.at(-1).name, "OrderRow");
  assert.equal(structure.threeLevels.at(-1).parent, structure.twoLevels.at(-1).id);
  await reactPage.evaluate(() => window.annotation.toolbar.setLayout(true));
  await reactOverlay.control("选取页面元素");
  await reactPage.mouse.click(row.x + row.width / 2, row.y + row.height / 2);
  assert.equal(await reactPage.evaluate(() => window.annotation.layout.canvas.state.items[0].target.component.name), "OrderRow");
  await reactOverlay.control("Section");
  await reactPage.mouse.click(480, 300);
  await reactPage.waitForFunction(() => window.annotation.layout.canvas.state.items.length === 2);
  await reactOverlay.control("进入 Section");
  // Scroll the categorized palette rather than placing through the page API.
  const { nodes: paletteNodes } = await reactOverlay.session.send("Accessibility.getFullAXTree");
  const buttonChoice = paletteNodes.find(node => node.role?.value === "button" && node.name?.value === "Button");
  assert.ok(buttonChoice);
  await reactOverlay.session.send("DOM.scrollIntoViewIfNeeded", { backendNodeId: buttonChoice.backendDOMNodeId });
  await reactOverlay.control("Button");
  await reactPage.mouse.click(250, 230);
  await reactPage.waitForFunction(() => window.annotation.layout.canvas.state.items.length === 3);
  const beforeMove = await reactPage.evaluate(() => window.annotation.layout.canvas.state);
  assert.equal(beforeMove.items[2].parent, beforeMove.items[1].id);
  await reactOverlay.control("返回页面");
  assert.equal(await reactPage.evaluate(() => window.annotation.layout.canvas.state.scope), null, "breadcrumb returns to page scope");
  const { nodes: canvasNodes } = await reactOverlay.session.send("Accessibility.getFullAXTree");
  const sectionName = canvasNodes.find(node => /Section.*(添加批注|Add note)/.test(node.name?.value ?? "") && node.role?.value === "button");
  assert.ok(sectionName, "The Section canvas label exposes its annotation action");
  const { object } = await reactOverlay.session.send("DOM.resolveNode", { backendNodeId: sectionName.backendDOMNodeId });
  await reactOverlay.session.send("Runtime.callFunctionOn", { objectId: object.objectId,
    functionDeclaration: "async function() { await Promise.all(this.parentElement.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => {}))); }",
    awaitPromise: true });
  const sectionBounds = beforeMove.items[1].rect;
  const x = sectionBounds.x + 100;
  const y = sectionBounds.y + sectionBounds.height - 20;
  await reactPage.mouse.move(x, y);
  await reactPage.mouse.down();
  await reactPage.mouse.move(x + 45, y + 24, { steps: 5 });
  await reactPage.mouse.up();
  const afterMove = await reactPage.evaluate(() => window.annotation.layout.canvas.state);
  assert.deepEqual(afterMove.items[1].rect, { ...sectionBounds, x: sectionBounds.x + 45, y: sectionBounds.y + 24 });
  assert.deepEqual(afterMove.items[2].rect, beforeMove.items[2].rect,
    "moving the container keeps its child in local coordinates");
  assert.equal(afterMove.items[1].rect.x + afterMove.items[2].rect.x,
    sectionBounds.x + beforeMove.items[2].rect.x + 45, "child global bounds follow the container");
  await reactOverlay.control("线框");
  const savedLayout = await reactPage.evaluate(() => {
    const canvas = window.annotation.layout.canvas;
    const [element, section, button] = canvas.state.items;
    canvas.edit(button.id, { text: "Confirm order", comment: "Keep this action next to the total" });
    canvas.reparent(element.id, section.id);
    const layout = canvas.state;
    try { canvas.reparent(section.id, element.id); }
    catch { return { mode: layout.mode, items: layout.items, sequence: layout.sequence }; }
    throw new Error("A circular layout was accepted");
  });
  assert.equal(savedLayout.mode, "wireframe");
  assert.equal(savedLayout.items.at(-1).parent, savedLayout.items[1].id);
  await reactPage.evaluate(() => window.annotation.session.flush());
  await reactPage.reload();
  await cdp.send("Extensions.triggerAction", { id, targetId: reactTargets.find(({ url }) => url === reactPage.url()).targetId });
  await reactPage.waitForFunction(() => Boolean(window.annotation?.session?.state?.rootId));
  await reactPage.evaluate(() => window.annotation.toolbar.setLayout(true));
  const recovered = await reactPage.evaluate(async () => ({ state: window.annotation.layout.canvas.state, markdown: await window.annotation.feedback.format() }));
  assert.deepEqual(recovered.state.items, savedLayout.items);
  assert.match(recovered.markdown, /Layout \(wireframe\)/);
  assert.match(recovered.markdown, /  - button: Confirm order/);
  assert.match(recovered.markdown, /Keep this action next to the total/);
  await reactOverlay.control("发送反馈");
  await reactOverlay.control(/^已保存并排队发送：/, false);
  const layoutTab = context.waitForEvent("page");
  await reactOverlay.control("打开素材库");
  const layoutPage = await layoutTab;
  await layoutPage.waitForURL(`${webURL}#*`);
  const exportedLayout = await new Workspace(layoutPage).export("导出");
  assert.deepEqual(exportedLayout.resources[0].data.layout, savedLayout);
  const layoutSubmission = fixture.submissions().find(({ rootId }) => rootId === exportedLayout.entry.rootId);
  assert.deepEqual((await fixture.taskRead(layoutSubmission.token)).submission.resources[0].data.layout, savedLayout);
  await layoutPage.close();
  const automationSettings = await context.newPage();
  await automationSettings.goto(`chrome-extension://${id}/options.html`);
  const includeImagesBox = automationSettings.getByRole("checkbox", { name: /包含图片和文件/ });
  const includeReactBox = automationSettings.getByRole("checkbox", { name: /包含详细 React 诊断/ });
  const confirmBeforeSendBox = automationSettings.getByRole("checkbox", { name: /发送前确认跨页范围/ });
  const autoSubmit = automationSettings.getByRole("checkbox", { name: /自动发送/ });
  await autoSubmit.check();
  await automationSettings.getByRole("button", { name: "保存" }).click();
  await automationSettings.getByRole("status").filter({ hasText: /^已保存$/ }).waitFor();
  await automationSettings.reload();
  await autoSubmit.waitFor();
  assert.equal(await autoSubmit.isChecked(), true);
  await reactPage.bringToFront();
  await reactPage.waitForFunction(() => window.annotation.settings.autoSubmit);
  await reactPage.evaluate(() => window.annotation.feedback.add("#portal > .order", "Automatically sent after save"));
  const automatic = await reactOverlay.finishAndOpen(context);
  await automatic.waitForURL(`${webURL}#*`);
  const automaticId = new URL(automatic.url()).hash.slice(1);
  const automaticEvent = fixture.submissions().find(({ rootId }) => rootId === automaticId);
  assert.ok(automaticEvent);
  const { submission: automaticSubmission } = await fixture.taskRead(automaticEvent.token);
  assert.equal(automaticSubmission.attachments.filter(({ mimeType }) => mimeType === "application/json").length, 0);
  assert.ok(automaticSubmission.resources.find(({ kind }) => kind === "dom-element").data.diagnostic.nodes.length);
  await automatic.close();
  await automationSettings.bringToFront();
  await autoSubmit.uncheck();
  await confirmBeforeSendBox.check();
  await includeReactBox.uncheck();
  await includeImagesBox.uncheck();
  await automationSettings.getByRole("button", { name: "保存" }).click();
  await automationSettings.getByRole("status").filter({ hasText: /^已保存$/ }).waitFor();
  await automationSettings.reload();
  await confirmBeforeSendBox.waitFor();
  assert.equal(await confirmBeforeSendBox.isChecked(), true);
  assert.equal(await includeReactBox.isChecked(), false);
  assert.equal(await includeImagesBox.isChecked(), false);
  assert.equal(await autoSubmit.isChecked(), false);
  await reactPage.bringToFront();
  await reactPage.waitForFunction(() => !window.annotation.settings.autoSubmit &&
    window.annotation.settings.confirmBeforeSend &&
    !window.annotation.settings.includeReact &&
    !window.annotation.settings.includeImages);
  await reactPage.evaluate(() => window.annotation.feedback.add("#portal > .order", "Confirmed send without React or images"));
  await reactOverlay.control("发送反馈");
  await reactOverlay.control("确认发送");
  await reactOverlay.control(/^已保存并排队发送：/, false);
  const confirmedTab = context.waitForEvent("page");
  await reactOverlay.control("打开素材库");
  const confirmedPage = await confirmedTab;
  await confirmedPage.waitForURL(`${webURL}#*`);
  const confirmedId = new URL(confirmedPage.url()).hash.slice(1);
  const confirmedEvent = fixture.submissions().find(({ rootId }) => rootId === confirmedId);
  assert.ok(confirmedEvent);
  const { submission: confirmedSubmission } = await fixture.taskRead(confirmedEvent.token);
  assert.equal(confirmedSubmission.attachments.length, 0);
  assert.equal(confirmedSubmission.resources.find(({ kind }) => kind === "dom-element").data.diagnostic, undefined);
  await confirmedPage.close();
  await automationSettings.bringToFront();
  await confirmBeforeSendBox.uncheck();
  await includeReactBox.check();
  await includeImagesBox.check();
  await automationSettings.getByRole("button", { name: "保存" }).click();
  await automationSettings.getByRole("status").filter({ hasText: /^已保存$/ }).waitFor();
  await reactPage.waitForFunction(() => !window.annotation.settings.confirmBeforeSend &&
    window.annotation.settings.includeReact &&
    window.annotation.settings.includeImages);
  await automationSettings.close();
  await reactPage.close();

  await page.bringToFront();
  const target = targetInfos.find(({ url }) => url === page.url());
  await cdp.send("Extensions.triggerAction", { id, targetId: target.targetId });
  const overlay = new PageOverlay(page, await context.newCDPSession(page));
  await overlay.control("正在批注，点击暂停", false);
  await page.evaluate(() => {
    const iframe = document.createElement("iframe");
    iframe.id = "annotation-frame";
    iframe.srcdoc = "<button id='inside'>Inside the frame</button>";
    iframe.style.cssText = "position:fixed;top:100px;left:100px;width:200px;height:100px";
    document.body.append(iframe);
  });
  await page.frameLocator("#annotation-frame").getByText("Inside the frame").waitFor();
  const innerTarget = await page.evaluate(() => {
    const note = window.annotation.selection.select("#annotation-frame ::frame #inside");
    const result = note.state.resources[0];
    note.editor.cancel();
    document.querySelector("#annotation-frame").remove();
    return result;
  });
  assert.equal(innerTarget.frame, "about:srcdoc");
  assert.equal(innerTarget.observed.textExcerpt, "Inside the frame");
  assert.equal(innerTarget.component, undefined);
  assert.deepEqual(await page.evaluate(() => Object.keys(window.annotation).sort()),
    ["drawing", "feedback", "images", "layout", "selection", "session", "settings", "structure", "subscribe", "toolbar"]);
  await overlay.control("标注工具");
  await overlay.control("画笔");
  await page.mouse.move(130, 100);
  await page.mouse.down();
  await page.mouse.move(190, 150, { steps: 4 });
  await page.mouse.up();
  assert.equal(await page.evaluate(() => window.annotation.drawing.state.strokes.length), 1);
  await page.keyboard.press("Escape");
  await overlay.control("选区截图");
  await page.mouse.move(130, 100);
  await page.mouse.down();
  await page.mouse.move(300, 250, { steps: 4 });
  await page.mouse.up();
  await overlay.control("截图已加入页面反馈", false);
  const screenshotId = await page.evaluate(() => window.annotation.images.result.imageId);
  await overlay.expectNoticeToExpire("截图已加入页面反馈");
  await overlay.control("移除截图：选区截图");
  assert.equal(await page.evaluate(() => window.annotation.images.result), null);
  await overlay.control("可见区域截图");
  await overlay.control("编辑截图：可见区域截图", false);
  assert.deepEqual(await page.evaluate(() => window.annotation.feedback.list()), []);
  const screenshotOnly = await overlay.finishAndOpen(context);
  await screenshotOnly.waitForURL(`${webURL}#*`);
  const screenshotWorkspace = new Workspace(screenshotOnly);
  const screenshotGraph = await screenshotWorkspace.export("导出");
  assert.equal(screenshotGraph.resources[0].kind, "page-feedback");
  assert.equal(screenshotGraph.resources[0].data.strokes.length, 1);
  assert.equal(await screenshotWorkspace.button("保存").count(), 0);
  assert.equal(await screenshotWorkspace.button("添加引用").count(), 0);
  assert.deepEqual(screenshotGraph.missing, []);
  const images = screenshotGraph.resources.filter(({ kind }) => kind === "image");
  assert.equal(images.length, 1);
  assert.notEqual(images[0].address.localPath[0], screenshotId);
  await screenshotOnly.close();
  await page.bringToFront();
  await overlay.control("正在批注，点击暂停", false);
  const twoNotes = await page.evaluate(() => {
    const session = window.annotation.feedback;
    return [session.add("h1", "First page comment"), session.add({ x: 180, y: 160 }, "Second page comment")]
      .map(({ id, state: { label, comment } }) => ({ id, label, comment }));
  });
  await overlay.control("选区截图");
  await page.mouse.move(120, 110);
  await page.mouse.down();
  await page.mouse.move(350, 250, { steps: 4 });
  await page.mouse.up();
  await overlay.control("编辑截图：选区截图", false);
  await overlay.expectNoticeToExpire("截图已加入页面反馈");
  await overlay.control("可见区域截图");
  await overlay.control("编辑截图：可见区域截图", false);
  assert.deepEqual(await page.evaluate(() => window.annotation.feedback.list().map(({ id, label, comment }) => ({ id, label, comment }))), twoNotes);
  const multiPage = await overlay.finishAndOpen(context);
  await multiPage.waitForURL(`${webURL}#*`);
  const multiWorkspace = new Workspace(multiPage);
  const multiGraph = await multiWorkspace.export("导出");
  const [multiRoot, ...contents] = multiGraph.resources;
  assert.equal(multiRoot.kind, "page-feedback");
  assert.equal(multiRoot.data.url, page.url());
  const children = contents.filter(({ address }) => address.localPath.length === 1);
  assert.deepEqual(children.map(({ kind }) => kind), ["annotation", "annotation", "image", "image"]);
  assert.deepEqual(children.slice(0, 2).map(({ data }) => [data.label, data.body, data.page]),
    twoNotes.map(({ label, comment }) => [label, comment, undefined]));
  assert.ok(children[2].data.captureRegion);
  assert.deepEqual(children[3].data.pageMarkers.map(({ label }) => label), [`${multiRoot.address.rootId}.1`, `${multiRoot.address.rootId}.2`]);
  assert.equal(await multiWorkspace.button("保存").count(), 0);
  const multiAddress = new URL(multiPage.url()).hash.slice(1);
  assert.match(multiAddress, /^[1-9]\d{2,}$/);
  for (const { address } of contents) for (const id of address.localPath) assert.match(id, /^[1-9]\d*$/);
  const formatResponse = await fetch(new URL("/api/v1/library", multiPage.url()), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ operation: "format", args: [multiRoot.address] }),
  });
  const { value: multiMarkdown } = await formatResponse.json();
  assert.match(multiMarkdown, /\*\*Feedback:\*\* First page comment/);
  assert.doesNotMatch(multiMarkdown, /;base64,/);
  const dom = contents.find(({ kind }) => kind === "dom-element");
  assert.ok(multiMarkdown.includes(`**Location:** ${dom.data.locators.find(({ strategy }) => strategy === "css").value}`));
  assert.equal(multiMarkdown.includes(`/${[dom.address.rootId, ...dom.address.localPath].join(".")})`), false);
  for (const child of children.slice(2)) {
    const path = `/api/v1/library/resources/${multiAddress}.${child.address.localPath[0]}.png`;
    assert.ok(multiMarkdown.includes(path));
    const imageResponse = await fetch(new URL(path, multiPage.url()));
    assert.equal(imageResponse.headers.get("content-type"), "image/png");
    assert.equal(Buffer.from(await imageResponse.arrayBuffer()).subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  }
  await multiWorkspace.button(`${multiAddress}.1 · First page comment`).click();
  assert.equal(await multiWorkspace.body.inputValue(), "First page comment");
  assert.equal(await multiWorkspace.button("保存").count(), 1);
  await multiPage.close();
  await page.bringToFront();
  await overlay.control("正在批注，点击暂停", false);
  const heading = await page.getByRole("heading").first().boundingBox();
  await page.mouse.click(heading.x + 20, heading.y + 10);
  await overlay.control("添加评论");
  await page.keyboard.insertText("Page feedback");
  await overlay.control("添加素材");
  await overlay.control("搜索根素材");
  await page.keyboard.insertText("Reference owner");
  await overlay.control(/查看内部：.*Reference owner/);
  await overlay.control(/Nested reference/);
  await overlay.control("保存评论");
  const onlineFeedback = await overlay.finishAndOpen(context);
  await onlineFeedback.waitForURL(`${webURL}#*`);
  const feedbackRoot = new URL(onlineFeedback.url()).hash.slice(1);
  await onlineFeedback.getByText("网页信息（插件补充）", { exact: true }).waitFor();
  assert.equal(await onlineFeedback.getByRole("button", { name: /页面信息/ }).count(), 0);
  const feedbackId = `${feedbackRoot}.1`;
  await onlineFeedback.goto(`${webURL}#${feedbackId}`);
  const savedBody = await onlineFeedback.getByLabel("批注正文").inputValue();
  assert.ok(savedBody.startsWith(`[${feedbackId}.1] Page feedback [`));
  assert.match(savedBody, /\[[1-9]\d{2,}\.1\]\s*$/);
  const feedbackURL = onlineFeedback.url();
  await onlineFeedback.close();

  await page.bringToFront();
  await page.mouse.click(heading.x + 20, heading.y + 10);
  await overlay.control("添加评论");
  await page.keyboard.insertText("Unfinished first page");
  await page.reload();
  await cdp.send("Extensions.triggerAction", { id, targetId: target.targetId });
  await overlay.control("添加评论", false);
  assert.match(await page.evaluate(() => window.annotation.feedback.active.editor.state.comment), /Unfinished first page/);
  await overlay.control("取消评论");
  await page.evaluate(() => window.annotation.feedback.add("h1", "First page retained"));
  const secondPage = await context.newPage();
  await secondPage.goto(new URL("/second", webURL).href);
  const secondCdp = await context.newCDPSession(secondPage);
  const { targetInfos: tabs } = await cdp.send("Target.getTargets", { filter });
  const secondTarget = tabs.find(({ url }) => url === secondPage.url());
  await cdp.send("Extensions.triggerAction", { id, targetId: secondTarget.targetId });
  const secondOverlay = new PageOverlay(secondPage, secondCdp);
  await secondOverlay.control("正在批注，点击暂停", false);
  await secondOverlay.control("可见区域截图");
  await secondOverlay.control("编辑截图：可见区域截图", false);
  const secondHeading = await secondPage.getByRole("heading").first().boundingBox();
  await secondPage.mouse.click(secondHeading.x + 20, secondHeading.y + 10);
  await secondOverlay.control("添加评论");
  await secondPage.keyboard.insertText("Second page retained");
  const readComposer = () => secondPage.evaluate(() => window.annotation.feedback.active?.editor?.state.comment);
  const originalBody = await readComposer();
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(webURL).origin });
  const tabCount = context.pages().length;
  await secondOverlay.control("复制反馈");
  await secondOverlay.control("已复制反馈 Markdown", false);
  assert.equal(await readComposer(), originalBody, "Copy keeps the open editor and its exact text");
  assert.equal(context.pages().length, tabCount);
  assert.equal(await secondPage.evaluate(() => window.annotation.session.state.active), true);
  const markdown = await secondPage.evaluate(() => navigator.clipboard.readText());
  assert.match(markdown, /First page retained/);
  assert.match(markdown, /Second page retained/);
  assert.match(markdown, /\*\*Location:\*\*/);
  assert.match(markdown, /Page Feedback: http[^\n]*\/second/);
  assert.doesNotMatch(markdown, /data:[^\n]*;base64,/);
  assert.match(markdown, /\[Resource API\]\(http:\/\/127\.0\.0\.1:\d+\/api\/v1\/library\/resources\/\d+\)/);
  const copiedPng = markdown.match(/http:\/\/127\.0\.0\.1:\d+\/api\/v1\/library\/resources\/[\d.]+\.png/);
  assert.ok(copiedPng, "Copied Markdown includes an uploaded PNG attachment link");
  const copiedPngResponse = await fetch(copiedPng[0]);
  assert.equal(copiedPngResponse.status, 200);
  const copiedPngBytes = new Uint8Array(await copiedPngResponse.arrayBuffer());
  assert.deepEqual([...copiedPngBytes.slice(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  await secondOverlay.control("添加评论");
  await secondPage.keyboard.press("End");
  await secondPage.keyboard.insertText(" with changes");
  await secondOverlay.control("复制反馈");
  await secondPage.waitForFunction(() => navigator.clipboard.readText().then((text) => text.includes("with changes")));
  assert.match(await secondPage.evaluate(() => navigator.clipboard.readText()), /\[Resource API\]\(http:\/\/127\.0\.0\.1:\d+\/api\/v1\/library\/resources\/\d+\)/);
  assert.match(await readComposer(), /with changes/);
  const finished = await secondOverlay.finishAndOpen(context);
  await finished.waitForURL(`${webURL}#*`);
  const published = await new Workspace(finished).export("导出");
  assert.equal(published.resources[0].data.pages.length, 2);
  await finished.close();
  await secondPage.close();
  await page.bringToFront();
  await page.waitForFunction(() => window.annotation.feedback.list().length === 0);

  await fixture.stop();
  await page.bringToFront();
  await overlay.control("正在批注，点击暂停", false);
  await page.mouse.click(heading.x + 20, heading.y + 10);
  await overlay.control("添加评论");
  await page.keyboard.insertText("Saved while server offline");
  await overlay.control("保存评论");
  await overlay.control("复制反馈");
  await overlay.control(/^资源上传失败，未完成复制/, false);
  assert.equal(await page.evaluate(() => window.annotation.feedback.list().length), 1);
  await overlay.control("发送反馈");
  await overlay.control(/^已保存并排队发送：/, false);
  const offlineTab = context.waitForEvent("page");
  await overlay.control("打开素材库");
  const offlinePage = await offlineTab;
  await offlinePage.waitForURL(`${libraryURL}#*`);
  const offline = new Workspace(offlinePage);
  const offlineHash = new URL(offlinePage.url()).hash;
  await offlinePage.goto(`${libraryURL}${offlineHash}.1`);
  assert.match(await offline.body.inputValue(), /Saved while server offline/);
  await offline.status(/待同步/);
  await page.close();
  await fixture.start();
  fixture.dropSync = true;
  await worker.evaluate(() => chrome.alarms.create("annotation-library-sync", { when: Date.now() + 500 }));
  await work.page.goto(libraryURL + offlineHash);
  await work.editor.getByRole("button", { name: /Saved while server offline/ }).first().click();
  await work.page.waitForURL(`${libraryURL}${offlineHash}.1`);
  await work.page.goto(`${webURL}${offlineHash}.1`);
  assert.match(await work.body.inputValue(), /Saved while server offline/);
  const offlineEvents = fixture.submissions().filter(({ rootId }) => `#${rootId}` === offlineHash);
  assert.equal(offlineEvents.length, 1);
  assert.deepEqual((await fixture.taskRead(offlineEvents[0].token)).submission.attachments, []);
  fixture.dropSync = false;
  await offlinePage.close();
  await work.page.goto(feedbackURL);
  assert.equal(await work.body.inputValue(), savedBody);
  const graph = await work.export("导出");
  const comment = graph.resources.find(({ data }) => data.body?.includes("Page feedback"));
  assert.ok(comment);
  assert.deepEqual(comment.address, graph.entry);
  assert.equal(comment.data.body, savedBody);
  assert.ok(comment.relations.some(({ kind }) => kind === "references"));
  assert.ok(graph.resources.some(({ data }) => data.body === "Nested reference"));
  const url = `${webURL}#${[comment.address.rootId, ...comment.address.localPath].join(".")}`;
  await work.page.goto(url);
  const competing = new Workspace(await context.newPage());
  await competing.page.goto(url);
  await competing.body.fill("Latest saved comment");
  await competing.button("保存").click();
  await competing.status("已保存");
  await work.body.fill("Conflicting draft");
  await work.button("保存").click();
  await work.status("保存未提交");
  assert.equal(await work.body.inputValue(), "Latest saved comment");
  await work.page.reload();
  await work.status("草稿仍保留");
  assert.equal((await work.export("下载草稿")).data.body, "Conflicting draft");
  await work.button("继续编辑").click();
  await work.body.fill("Reconciled comment");
  await work.button("保存").click();
  await work.status("已保存");
  assert.equal((await work.export("导出")).resources[0].data.body, "Reconciled comment");

  fixture.dropPublication = true;
  await work.button("新建批注").click();
  await work.body.fill("Publication with lost confirmation");
  await work.button("发布").click();
  await work.status("服务器未确认写入结果");
  assert.ok(fixture.droppedWrites.length >= 2);
  assert.equal(new Set(fixture.droppedWrites).size, 1);
  await fixture.stop();
  fixture.dropPublication = false;
  await fixture.start();
  await work.page.reload();
  await work.button("确认上一次操作").click();
  await work.status("已确认上一次操作");
  const results = work.page.getByRole("region", { name: "素材目录" });
  await results.getByRole("searchbox").fill("Publication with lost confirmation");
  await results.getByRole("button", { name: /Publication with lost confirmation/ }).waitFor();
  assert.equal(await results.getByRole("button", { name: /Publication with lost confirmation/ }).count(), 1);
  assert.equal(await work.body.inputValue(), "Publication with lost confirmation");

  const localConflict = new Workspace(await context.newPage());
  await localConflict.page.goto(libraryURL + new URL(url).hash);
  await localConflict.body.waitFor();
  await localConflict.button("立即同步").click();
  await localConflict.status("已检查同步队列");
  assert.equal(await localConflict.body.inputValue(), "Reconciled comment");
  fixture.pauseReplication = true;
  await localConflict.body.fill("Offline version retained");
  await localConflict.button("保存").click();
  await localConflict.status(/待同步/);
  await work.page.goto(url);
  await work.body.fill("Web version retained");
  await work.button("保存").click();
  await work.status("已保存");
  await localConflict.publish("Independent offline publication");
  fixture.pauseReplication = false;
  await localConflict.button("立即同步").click();
  await localConflict.status("服务器素材已变更");
  await work.page.reload();
  assert.equal(await work.body.inputValue(), "Web version retained");
  await work.page.getByRole("button", { name: /Independent offline publication/ }).waitFor();
  await localConflict.page.goto(libraryURL + new URL(url).hash);
  assert.equal(await localConflict.body.inputValue(), "Offline version retained");
});
