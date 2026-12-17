import assert from "node:assert/strict";
import test from "node:test";
import "../extension/capture/target-adapters.js";

test("TargetAdapterRegistry resolves bridged canvas nodes, unbridged canvas surfaces, and cross-origin iframes", () => {
  const { TargetAdapterRegistry } = globalThis.AnnotationTargetAdapters;
  const registry = new TargetAdapterRegistry();

  const canvasEl = {
    tagName: "CANVAS",
    id: "stage",
    getAttribute: (name) => (name === "aria-label" ? "Design Stage" : null),
    getBoundingClientRect: () => ({ x: 10, y: 20, width: 800, height: 600 }),
  };

  // Unbridged canvas fallback
  delete globalThis.__ANNOTATION_CANVAS_BRIDGE__;
  const unbridged = registry.resolve({ element: canvasEl, x: 100, y: 120 }, { url: "http://127.0.0.1:5173/" });
  assert.equal(unbridged.adapter, "canvas-scene");
  assert.equal(unbridged.kind, "canvas-surface");
  assert.match(unbridged.semantic.boundaryHint, /__ANNOTATION_CANVAS_BRIDGE__/);

  // Bridged canvas scene node
  globalThis.__ANNOTATION_CANVAS_BRIDGE__ = {
    hitTest: () => ({
      scenePath: "stage/layer-1/card-42",
      label: "CheckoutCard",
      type: "GroupNode",
      hierarchyPath: ["Stage", "FlowLayer", "CheckoutCard"],
      sourceLocation: "src/canvas/CheckoutCard.ts:48",
      localRect: { x: 420, y: 310, width: 240, height: 120 },
      diagnostic: { selected: true },
    }),
  };
  try {
    const bridged = registry.resolve({ element: canvasEl, x: 100, y: 120 }, { url: "http://127.0.0.1:5173/", includeDiagnostic: true });
    assert.equal(bridged.kind, "canvas-node");
    assert.equal(bridged.semantic.label, "CheckoutCard");
    assert.deepEqual(bridged.locators, [{ strategy: "scene-path", value: "stage/layer-1/card-42" }]);
    assert.deepEqual(bridged.diagnostic, { selected: true });
  } finally {
    delete globalThis.__ANNOTATION_CANVAS_BRIDGE__;
  }

  // Cross-origin iframe boundary
  const iframeEl = {
    tagName: "IFRAME",
    get contentDocument() {
      throw new Error("SecurityError");
    },
    getAttribute: (name) => (name === "src" ? "https://third-party.example/embed" : "Embedded Widget"),
    getBoundingClientRect: () => ({ x: 0, y: 0, width: 400, height: 300 }),
  };
  const frame = registry.resolve({ element: iframeEl }, { url: "http://127.0.0.1:5173/" });
  assert.equal(frame.adapter, "cross-origin-frame");
  assert.equal(frame.kind, "cross-origin-iframe");
  assert.match(frame.semantic.boundaryHint, /同源策略/);
});

test("RuntimeEvidenceCollector captures failed fetch responses cleanly", async () => {
  const { RuntimeEvidenceCollector } = globalThis.AnnotationTargetAdapters;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 500 });
  try {
    const collector = new RuntimeEvidenceCollector().install();
    await globalThis.fetch("http://127.0.0.1:5173/api/orders");
    const snap = collector.snapshot();
    assert.equal(snap.installed, true);
    assert.equal(snap.networkFailures.length, 1);
    assert.equal(snap.networkFailures[0].status, 500);
    collector.clear();
    assert.equal(collector.snapshot().networkFailures.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
