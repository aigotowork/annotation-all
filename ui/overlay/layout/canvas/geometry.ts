/** @aiPurpose Own selection bounds, edge constraints and alignment independently of pointer events. */
import type { Rect } from "../types";
export type ResizeDirection = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export type AlignmentGuide = { axis: "x" | "y"; pos: number };
export const resizeDirections: ResizeDirection[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** @aiPurpose Calculate document-space geometry with a shared minimum size. @aiUsage Create from draft bounds before a move or resize. */
export class CanvasBounds {
  readonly rect: Rect;
  constructor(rect: Rect) { this.rect = rect; }

  static enclosing(rectangles: Rect[]): CanvasBounds {
    const left = Math.min(...rectangles.map(rect => rect.x));
    const top = Math.min(...rectangles.map(rect => rect.y));
    return new CanvasBounds({ x: left, y: top,
      width: Math.max(...rectangles.map(rect => rect.x + rect.width)) - left,
      height: Math.max(...rectangles.map(rect => rect.y + rect.height)) - top });
  }

  translate(x: number, y: number): Rect {
    return { ...this.rect, x: Math.max(0, this.rect.x + x), y: Math.max(0, this.rect.y + y) };
  }

  resize(direction: ResizeDirection, dx: number, dy: number): Rect {
    const { x, y, width, height } = this.rect;
    const left = direction.includes("w") ? Math.max(0, Math.min(x + width - 24, x + dx)) : x;
    const top = direction.includes("n") ? Math.max(0, Math.min(y + height - 24, y + dy)) : y;
    const right = direction.includes("e") ? Math.max(left + 24, x + width + dx) : x + width;
    const bottom = direction.includes("s") ? Math.max(top + 24, y + height + dy) : y + height;
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  intersects(other: Rect) {
    return this.rect.x < other.x + other.width && other.x < this.rect.x + this.rect.width &&
      this.rect.y < other.y + other.height && other.y < this.rect.y + this.rect.height;
  }
}

/** @aiPurpose Resolve the closest edge or center alignment within five pixels. @aiUsage Exclude moving objects from the target set. */
export class AlignmentIndex {
  private axes: Record<"x" | "y", number[]>;
  constructor(rectangles: Rect[]) {
    this.axes = { x: rectangles.flatMap(rect => [rect.x, rect.x + rect.width / 2, rect.x + rect.width]),
      y: rectangles.flatMap(rect => [rect.y, rect.y + rect.height / 2, rect.y + rect.height]) };
  }

  align(rect: Rect, direction?: ResizeDirection) {
    const sources = {
      x: direction ? [direction.includes("w") ? rect.x : direction.includes("e") ? rect.x + rect.width : NaN] : [rect.x, rect.x + rect.width / 2, rect.x + rect.width],
      y: direction ? [direction.includes("n") ? rect.y : direction.includes("s") ? rect.y + rect.height : NaN] : [rect.y, rect.y + rect.height / 2, rect.y + rect.height],
    };
    const offsets = { x: 0, y: 0 };
    const guides: AlignmentGuide[] = [];
    for (const axis of ["x", "y"] as const) {
      let distance = 5;
      let guide: number | undefined;
      for (const target of this.axes[axis]) {
        for (const source of sources[axis]) {
          const offset = target - source;
          if (Math.abs(offset) < distance) {
            offsets[axis] = offset;
            distance = Math.abs(offset);
            guide = target;
          }
        }
      }
      if (guide !== undefined) guides.push({ axis, pos: guide });
    }
    return { dx: offsets.x, dy: offsets.y, guides };
  }
}
