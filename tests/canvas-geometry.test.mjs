import assert from "node:assert/strict";
import test from "node:test";
import { CanvasBounds, AlignmentIndex } from "../ui/overlay/layout/canvas/geometry.ts";
import { WireframeScene } from "../ui/overlay/layout/preview/wireframe-model.ts";
import { COMPONENT_MAP } from "../extension/domain/layout-components.js";

test("canvas geometry preserves opposite edges and its minimum size during resizing", () => {
  const bounds = new CanvasBounds({ x: 50, y: 60, width: 100, height: 80 });
  assert.deepEqual(bounds.resize("nw", 200, 200), { x: 126, y: 116, width: 24, height: 24 });
  assert.deepEqual(bounds.resize("nw", -100, -100), { x: 0, y: 0, width: 150, height: 140 });
  assert.deepEqual(bounds.translate(-100, -100), { x: 0, y: 0, width: 100, height: 80 });
});

test("canvas alignment constrains only the active resize edge", () => {
  const index = new AlignmentIndex([{ x: 100, y: 200, width: 100, height: 100 }]);
  assert.deepEqual(index.align({ x: 51, y: 150, width: 47, height: 48 }, "e"), {
    dx: 2, dy: 0, guides: [{ axis: "x", pos: 100 }],
  });
  assert.equal(new CanvasBounds({ x: 0, y: 0, width: 10, height: 10 }).intersects({ x: 20, y: 20, width: 10, height: 10 }), false);
});

test("every catalog kind has a finite wireframe scene while imported elements stay transparent", () => {
  for (const component of Object.values(COMPONENT_MAP)) {
    const scene = new WireframeScene(component.type, component.width, component.height, "批注");
    assert.equal(scene.parts.length > 0, component.type !== "element", component.type);
    for (const part of scene.parts) assert.ok([part.x, part.y, part.width, part.height].every(Number.isFinite));
  }
});
