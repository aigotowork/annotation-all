import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { chromium } from "playwright";
import { createLibraryServer } from "../../server/index.mjs";
import { AnnotationTaskClient } from "../../opencode-plugin/client.js";

test("reviewer publishes owned evidence, checks sharing scope, sends once and receives task report", async t => {
  const dir = await mkdtemp(join(tmpdir(), "annotation-handoff-"));
  const filename = join(dir, "library.sqlite");
  const server = createLibraryServer({ filename });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: "chromium" });
  t.after(async () => {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });
  const page = await browser.newPage({ permissions: ["clipboard-read", "clipboard-write"] });
  page.setDefaultTimeout(6000);
  const button = name => page.getByRole("button", { name, exact: true });
  await page.goto(`${origin}/library/`);
  await button("新建批注").click();
  await page.getByLabel("批注标题").fill("[P1] 切换队列后复制错误");
  await page.getByLabel("批注正文").fill("请保留草稿，明确操作对象。");
  await page.getByLabel("选择图片或文件").setInputFiles(["日志", "复现"].map(name => ({ name: `${name}.txt`, mimeType: "text/plain", buffer: Buffer.from(name) })));
  await button("上移 复现.txt").click();
  await button("发布").click();
  await button("复制反馈").click();
  await page.locator(".workspace-status").filter({ hasText: "已复制" }).waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(copied, /\[P1\] 切换队列后复制错误/);
  assert.equal(await page.locator(".catalog-item").count(), 1);
  await button("发送给 Agent").click();
  await page.getByText("1 条批注 · 2 个附件").waitFor();
  await page.getByLabel("图片和文件").uncheck();
  await page.getByText("1 条批注 · 0 个附件").waitFor();
  await page.getByLabel("图片和文件").check();
  await page.getByText("1 条批注 · 2 个附件").waitFor();
  const approved = await page.locator(".dispatch pre").textContent();
  await button("确认发送").click();
  await page.getByText("未绑定应用", { exact: false }).first().waitFor();
  const db = new DatabaseSync(filename);
  const row = db.prepare("SELECT token FROM agent_tasks LIMIT 1").get();
  db.prepare("UPDATE agent_tasks SET status='dispatched' WHERE token=?").run(row.token);
  db.close();
  const taskUrl = `${origin}/api/v1/agent/tasks/${row.token}`;
  const client = new AnnotationTaskClient({ downloadRoot: join(dir, "downloads") });
  const { submission } = await client.getTask(taskUrl);
  assert.equal(submission.markdown, approved);
  assert.deepEqual(submission.attachments.map(a => a.name), ["复现.txt", "日志.txt"]);
  const downloaded = await client.downloadAttachment(taskUrl, submission.attachments[0].hash);
  assert.equal(await readFile(downloaded.path, "utf8"), "复现");
  await client.submitReport(taskUrl, {
    round: 1,
    summary: "已复现并修复",
    replies: [{ feedbackId: submission.feedback[0].id, body: "复现成功，已收到两份证据。" }],
    requestId: "review-reply",
  });
  await button("刷新状态").click();
  await page.locator(".dispatch").getByText("复现成功，已收到两份证据。").waitFor();
  await page.reload();
  await button("等待审查 · 第 1 轮 · 1 条回复").waitFor();
  await button("确认已解决").click();
  await button("已确认解决 · 第 1 轮 · 1 条回复").waitFor();
});
