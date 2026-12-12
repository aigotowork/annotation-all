import { LAYOUT_CONTAINER_KINDS } from "./types";
import type { DesignPlacement, LayoutScopePath } from "./types";

export const containerKey = (container?: { placementId: string }) => container ? `placement:${container.placementId}` : undefined;
export const placementContainer = (item: DesignPlacement) => LAYOUT_CONTAINER_KINDS.has(item.type)
  ? { placementId: item.id, label: item.label || item.type } : undefined;

/** Scope projection of the document draft shared by layout components. */
export class LayoutScope {
  constructor(readonly document: Document, readonly path: LayoutScopePath | undefined,
    readonly placements: DesignPlacement[]) {}
  get key() { return containerKey(this.path?.at(-1)); }
  get bounds() { return this.placements.find(item => item.id === this.path?.at(-1)?.placementId); }
  owns(item: DesignPlacement) { return containerKey(item.scope?.at(-1)) === this.key; }
  showPlacement(item: DesignPlacement) { return item; }
  containers() { return this.placements.filter(item => this.owns(item)).flatMap(item => {
    const container = placementContainer(item);
    return container ? [container] : [];
  }); }
  accepts(x: number, y: number) {
    const bounds = this.bounds;
    return !bounds || x + scrollX >= bounds.x && x + scrollX <= bounds.x + bounds.width &&
      y + scrollY >= bounds.y && y + scrollY <= bounds.y + bounds.height;
  }
  placementAt(x: number, y: number, exclude?: string) {
    return [...this.placements].reverse().find(item => item.id !== exclude &&
      !item.scope?.some(parent => parent.placementId === exclude) && placementContainer(item) &&
      this.owns(item) && x + scrollX >= item.x && x + scrollX <= item.x + item.width && y + scrollY >= item.y && y + scrollY <= item.y + item.height);
  }
}
