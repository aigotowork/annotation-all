import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { createLibraryServer } from "../server/index.mjs";

const execFileAsync = promisify(execFile);
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`)));

test("external agent CLI closes full loop: submit -> pull -> progress -> artifact -> report", async (t) => {
  const server = createLibraryServer({ filename: ":memory:" });
  const baseUrl = await listen(server);
  const work = mkdtempSync(join(tmpdir(), "aa-cli-loop-"));
  t.after(async () => {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    rmSync(work, { recursive: true, force: true });
  });

  const tinyPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2f0AAAAASUVORK5CYII=", "base64");
  const beforePath = join(work, "before.png");
  const afterPath = join(work, "after.png");
  writeFileSync(beforePath, tinyPng);
  writeFileSync(afterPath, tinyPng);

  const sub = await execFileAsync(process.execPath, [
    "bin/annotation-all.mjs", "submit", "--url", baseUrl,
    "--target", "http://127.0.0.1:5173/orders",
    "--title", "CLI Loop Test",
    "--comment", "Action button clipped",
    "--selector", "button.submit",
    "--screenshot", beforePath,
  ]);
  const submitted = JSON.parse(sub.stdout);
  assert.ok(submitted.submissionId);

  const handoff = (await (await fetch(`${baseUrl}/api/v1/opencode/handoff/${submitted.submissionId}`)).json()).value;
  const taskUrl = handoff.taskUrl;

  const outDir = join(work, "attachments");
  const pullRes = await execFileAsync(process.execPath, ["bin/annotation-all.mjs", "pull", taskUrl, "--out-dir", outDir]);
  const pulled = JSON.parse(pullRes.stdout);
  const fbId = pulled.submission.feedback[0].id;
  assert.equal(pulled.downloadedAttachments.length, 1);
  assert.equal(existsSync(pulled.downloadedAttachments[0].filePath), true);

  const progRes = await execFileAsync(process.execPath, [
    "bin/annotation-all.mjs", "progress", taskUrl, "--round", "1", "--message", "Investigating button width",
  ]);
  assert.equal(JSON.parse(progRes.stdout).status, "running");

  const artRes = await execFileAsync(process.execPath, [
    "bin/annotation-all.mjs", "artifact", taskUrl, "--round", "1", "--file", afterPath,
    "--caption", "Button width fixed", "--feedback-id", fbId,
  ]);
  assert.equal(JSON.parse(artRes.stdout).feedbackId, fbId);

  const repRes = await execFileAsync(process.execPath, [
    "bin/annotation-all.mjs", "report", taskUrl, "--round", "1",
    "--summary", "Fixed button clipping and verified in browser",
    "--reply", `${fbId}=Increased min-width and verified with after screenshot`,
  ]);
  assert.equal(JSON.parse(repRes.stdout).status, "review");
});
