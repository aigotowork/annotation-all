import { originalSetTimeout } from "../../design-system/motion/page-motion";
import type { DesignPlacement } from "./types";

export const LAYOUT_DROP_DWELL_MS = 400;
const POINTER_TOLERANCE = 6;

/** Tracks the one container explicitly targeted during a mouse drag. */
export class LayoutDropIntent {
  private pending?: { target: DesignPlacement; x: number; y: number };
  private ready?: DesignPlacement;
  private timer?: ReturnType<typeof originalSetTimeout>;

  constructor(private readonly show: (target?: DesignPlacement) => void) {}

  update(target: DesignPlacement | undefined, x: number, y: number): void {
    if (target && this.ready?.id === target.id) return;
    if (target && this.pending?.target.id === target.id &&
        Math.hypot(x - this.pending.x, y - this.pending.y) <= POINTER_TOLERANCE) return;
    this.cancel();
    if (!target) return;
    this.pending = { target, x, y };
    this.timer = originalSetTimeout(() => {
      this.ready = target;
      this.show(target);
    }, LAYOUT_DROP_DWELL_MS);
  }

  release(target?: DesignPlacement): DesignPlacement | undefined {
    const ready = this.ready?.id === target?.id ? target : undefined;
    this.cancel();
    return ready;
  }

  cancel(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.pending = undefined;
    if (this.ready) this.show(undefined);
    this.ready = undefined;
  }
}
