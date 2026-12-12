import assert from "node:assert/strict";
import test from "node:test";
import { build, stop } from "esbuild";
import { chromium } from "playwright";

test("paused page motion preserves cancellation, queued callbacks and annotation UI timers", { timeout: 30000 }, async () => {
  let browser;
  try {
    const bundle = await build({
      entryPoints: ["ui/design-system/motion/page-motion.ts"], bundle: true, write: false,
      format: "iife", globalName: "PageMotionTest", platform: "browser",
    });
    browser = await chromium.launch({ channel: "chromium", headless: true });
    const page = await browser.newPage();
    await page.setContent("<main>Host page</main>");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(async () => {
      const motion = globalThis.PageMotionTest;
      const calls = [];
      motion.freeze();
      setTimeout(() => calls.push("queued"), 0);
      const timer = setTimeout(() => calls.push("cancelled timer"), 0);
      const frame = requestAnimationFrame(() => calls.push("cancelled frame"));
      await new Promise(resolve => motion.originalSetTimeout(resolve, 40));
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      calls.push("UI timer");
      const paused = [...calls];
      motion.unfreeze();
      await new Promise(resolve => motion.originalSetTimeout(resolve, 40));
      return { paused, resumed: calls };
    });
    assert.deepEqual(result, { paused: ["UI timer"], resumed: ["UI timer", "queued"] });
  } finally {
    await browser?.close();
    await stop();
  }
});
