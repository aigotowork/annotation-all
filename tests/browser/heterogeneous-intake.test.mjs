import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { chromium } from "playwright";
import { createLibraryServer } from "../../server/index.mjs";

const close = (server) => new Promise((resolve) => server.close(resolve));
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`)));

test("heterogeneous pages (strict-CSP monorepo, non-React canvas, cross-origin iframe, runtime failures) inspect and submit cleanly", { timeout: 30000 }, async (t) => {
  const server = createLibraryServer({ filename: ":memory:" });
  const fixtureServer = createServer((req, res) => {
    if (req.url === "/monorepo-csp") {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'unsafe-inline'",
      });
      res.end(`<!doctype html><html><head><script src="/appinfo-sub.js"></script></head><body><main><button data-testid="pay-btn">Pay Now</button></main></body></html>`);
      return;
    }
    if (req.url === "/appinfo-sub.js") {
      res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
      res.end(`window.appinfo = { schemaVersion: 1, appId: "com.exp.monorepo", projectId: "checkout", displayName: "Checkout Subapp" };`);
      return;
    }
    if (req.url === "/non-react-canvas") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><body>
        <div id="portal-root"><div role="dialog" data-testid="modal-ok">Confirm Order</div></div>
        <canvas id="design-stage" aria-label="Flow Canvas" width="400" height="240"></canvas>
        <iframe id="third-party" title="External Map" src="about:blank" sandbox="allow-scripts"></iframe>
        <script>
          window.appinfo = { schemaVersion: 1, appId: "com.exp.nonreact", displayName: "Canvas Studio" };
          window.__ANNOTATION_CANVAS_BRIDGE__ = {
            hitTest: () => ({
              scenePath: "stage/nodes/checkout-card",
              label: "CheckoutCard",
              type: "GroupNode",
              hierarchyPath: ["Stage", "FlowLayer", "CheckoutCard"],
              sourceLocation: "src/canvas/CheckoutCard.ts:48"
            })
          };
        </script>
      </body></html>`);
      return;
    }
    res.writeHead(404).end();
  });
  const browser = await chromium.launch({ channel: "chromium" });
  t.after(async () => {
    await browser.close();
    await Promise.all([close(server), close(fixtureServer)]);
  });

  const [baseUrl, fixtureUrl] = await Promise.all([listen(server), listen(fixtureServer)]);
  const inspectCode = await (await fetch(`${baseUrl}/api/v1/agent/guides/inspect.js`)).text();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  // Use CDP init script so strict-CSP pages (script-src 'self', no unsafe-inline/unsafe-eval) still load inspect.js
  await page.addInitScript({ content: inspectCode });

  // 1. Strict-CSP Monorepo subapp
  await page.goto(`${fixtureUrl}/monorepo-csp`);
  const cspIdentity = await page.evaluate(() => window.appinfo);
  assert.equal(cspIdentity.appId, "com.exp.monorepo");
  assert.equal(cspIdentity.projectId, "checkout");
  const payTarget = await page.evaluate(() => window.AnnotationAgentInspect.inspectTarget('[data-testid="pay-btn"]'));
  assert.equal(payTarget.tag, "BUTTON");
  assert.equal(payTarget.textExcerpt, "Pay Now");

  // 2. Non-React Portal + Bridged Canvas + Sandbox iframe + RuntimeEvidenceCollector
  await page.goto(`${fixtureUrl}/non-react-canvas`);
  const nonReact = await page.evaluate(async () => {
    window.AnnotationAgentInspect.installRuntimeCollector();
    await fetch("/missing-endpoint-404").catch(() => {});
    return {
      appinfo: window.appinfo,
      modal: window.AnnotationAgentInspect.inspectTarget('[data-testid="modal-ok"]'),
      canvas: window.AnnotationAgentInspect.inspectTarget("#design-stage"),
      iframe: window.AnnotationAgentInspect.inspectTarget("#third-party"),
      runtime: window.AnnotationAgentInspect.readRuntimeEvidence(),
    };
  });
  assert.equal(nonReact.modal.textExcerpt, "Confirm Order");
  assert.equal(nonReact.canvas.targetDescriptor.adapter, "canvas-scene");
  assert.equal(nonReact.canvas.targetDescriptor.semantic.label, "CheckoutCard");
  assert.equal(nonReact.iframe.targetDescriptor.adapter, "cross-origin-frame");
  assert.equal(nonReact.runtime.networkFailures.length, 1);
  assert.equal(nonReact.runtime.networkFailures[0].status, 404);

  // 3. Extension-free submission intake enters Control Center cleanly
  const shotBuf = await page.screenshot({ type: "png" });
  const subRes = await (await fetch(`${baseUrl}/api/v1/agent/submissions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: `${fixtureUrl}/non-react-canvas`,
      title: "Non-React Canvas & Portal Review",
      viewport: { width: 1280, height: 800 },
      appinfo: nonReact.appinfo,
      annotations: [{
        title: "Canvas CheckoutCard spacing",
        priority: "high",
        body: "CheckoutCard overlaps edge; /missing-endpoint-404 returned 404.",
        target: nonReact.canvas,
        imageIndex: 0,
      }],
      images: [{ name: "canvas.png", mimeType: "image/png", base64: shotBuf.toString("base64") }],
    }),
  })).json();
  assert.ok(subRes.value.submissionId);
  assert.equal(subRes.value.task.status, "unbound");
});
