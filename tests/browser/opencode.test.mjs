import assert from "node:assert/strict";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import test from "node:test";
import { chromium } from "playwright";
import { createLibraryServer } from "../../server/index.mjs";
import { lanAddress } from "../../server/agent-api.mjs";
import { connectLibrary } from "../../extension/application/library-client.js";
import { httpLibraryTransport } from "../../extension/infrastructure/server-library.js";

const ip = Object.values(networkInterfaces()).flat().find(item => lanAddress(item.address))?.address;
const listen = server => new Promise(resolve => server.listen(0, ip, () => resolve(`http://${ip}:${server.address().port}`)));

function taskUrl(prompt) {
  return prompt.match(/http:\/\/[^/\s]+\/api\/v1\/agent\/tasks\/[A-Za-z0-9]{12}/)?.[0];
}

async function waitForPrompt(page, prompts, round) {
  for (let attempt = 0; attempt < 40 && !prompts[round - 1]?.includes(`第 ${round} 轮`); attempt++) {
    await page.waitForTimeout(100);
  }
  assert.ok(prompts[round - 1]?.includes(`第 ${round} 轮`), `OpenCode round ${round} prompt was not delivered`);
}

test("LAN control center connects to OpenCode, binds apps, dispatches, continues and resolves", {
  skip: !ip && "requires a LAN IPv4 interface", timeout: 30000,
}, async t => {
  let session;
  const prompts = [];
  const mock = createServer(async (request, response) => {
    const send = data => response.end(JSON.stringify(data));
    if (request.url === "/auth/connect/sample-pair") {
      assert.equal(request.headers.accept, "application/json");
      assert.equal(request.headers.authorization, undefined);
      return send({ token: "sample-session" });
    }
    assert.equal(request.headers.authorization, `Basic ${Buffer.from("opencode:sample-session").toString("base64")}`);
    if (request.url.startsWith("/api/agent?")) return send({ data: [{ id: "build", name: "Build", mode: "primary", hidden: false }] });
    if (request.url === "/api/info") return send({ version: "2.5.1" });
    if (request.url === "/api/project") return send([{ id: "other", canonical: "/work/other" },
      { id: "orders", name: "订单管理", canonical: process.cwd() }]);
    if (request.url === `/api/session/${session?.id}`) return send({ data: session });
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    assert.ok(chunks.length, `Unexpected empty OpenCode request body: ${request.method} ${request.url}`);
    const body = JSON.parse(Buffer.concat(chunks));
    if (request.url === "/api/session") {
      session = { ...body, projectID: "orders" };
      return send({ data: session });
    }
    assert.equal(request.url, `/api/session/${session.id}/prompt`);
    prompts.push(body.text);
    send({ data: { id: body.id, type: "user", sessionID: session.id, payload: { text: body.text } } });
  });
  const server = createLibraryServer({ filename: ":memory:" });
  const browser = await chromium.launch({ channel: "chromium" });
  t.after(async () => {
    await browser.close();
    await Promise.all([server, mock].map(item => new Promise(resolve => item.close(resolve))));
  });
  const [origin, url] = await Promise.all([listen(server), listen(mock)]);
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const button = name => page.getByRole("button", { name, exact: true });
  await page.goto(`${origin}/library/`);
  await button("应用与路由").click();
  await page.getByText("自动处理已关闭").waitFor();
  await page.getByText("使用配对链接").click();
  await page.getByLabel("配对链接").fill(`${url}/auth/connect/sample-pair`);
  await button("配对").click();
  await page.getByLabel("appId").fill("com.example.orders");
  await page.getByLabel("页面项目名称").fill("订单管理");
  await page.getByLabel("OpenCode 工作目录").fill(`${process.cwd()}/apps/orders`);
  await button("验证并添加绑定").click();
  await page.getByText("com.example.orders").waitFor();
  await button("开启自动处理").click();
  await page.getByRole("status").filter({ hasText: "自动处理已开启" }).waitFor();
  const { value: config } = await (await fetch(`${origin}/api/v1/opencode/config`)).json();
  assert.equal(config.annotationUrl, origin);
  assert.equal(config.paired, true);
  assert.equal(config.token, undefined);
  assert.equal(config.bindings[0].openCodeProjectId, "orders");
  const library = connectLibrary(httpLibraryTransport({ endpoint: `${origin}/api/v1/library` }));
  const root = await library.publish({ kind: "page-feedback", data: {
    title: "对齐订单列表", url: "http://localhost:4397/orders", viewport: { width: 1280, height: 800 },
    appinfo: { schemaVersion: 1, appId: "com.example.orders", displayName: "订单管理" },
  }, relations: [{ kind: "owns", localId: "1", resource: { kind: "annotation", data: { body: "调整行间距" } } }] });
  await page.goto(`${origin}/library/#${root.address.rootId}`);
  await button("发送给 Agent").click();
  await button("确认发送").click();
  for (const round of [1, 2]) {
    await page.getByText(`已投递 · 第 ${round} 轮`, { exact: false }).waitFor();
    await waitForPrompt(page, prompts, round);
    const link = taskUrl(prompts[round - 1]);
    assert.ok(link, `OpenCode round ${round} prompt does not contain a 12-character task URL`);
    const { value: { submission, task } } = await (await fetch(link)).json();
    if (round === 2) assert.equal(task.note, "再检查移动端");
    const result = await fetch(link, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "report", round, requestId: "report", summary: "已验证",
        replies: [{ feedbackId: submission.feedback[0].id, body: "已调整间距" }] }) });
    assert.equal(result.status, 200);
    await button("刷新状态").click();
    await button("确认已解决").waitFor();
    if (round === 1) {
      await button("要求继续处理").click();
      await page.getByLabel("补充要求").fill("再检查移动端");
      await button("发送补充要求").click();
    }
  }
  await button("确认已解决").click();
  await button("已确认解决 · 第 2 轮 · 2 条回复").waitFor();
  await page.reload();
  await button("已确认解决 · 第 2 轮 · 2 条回复").waitFor();
});
