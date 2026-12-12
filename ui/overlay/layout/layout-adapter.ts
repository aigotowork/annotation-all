import { COMPONENT_MAP, DEFAULT_SIZES, LAYOUT_CONTAINER_KINDS } from "./types";
import type { Rect, LayoutNodeView, LayoutScopeNode, DesignPlacement, LayoutCanvasPort } from "./types";

/** The document model owns all writes; React consumes global-coordinate views. */
export class LayoutDraftAdapter {
  constructor(readonly layout: LayoutCanvasPort, private readonly report: (message: string) => void,
    private readonly bounds: (layout: LayoutCanvasPort, id: number) => Rect) {}

  private run(operation: () => unknown): boolean {
    try { operation(); return true; }
    catch (error) { this.report(error instanceof Error ? error.message : String(error)); return false; }
  }

  getSnapshot() {
    const state = this.layout.state;
    const items: LayoutNodeView[] = state.items.map(item => ({
      ...item, bounds: this.bounds(this.layout, item.id), children: [],
    }));
    const byId = new Map(items.map(item => [item.id, item]));
    const tree: LayoutNodeView[] = [];
    for (const item of items) (byId.get(item.parent!)?.children ?? tree).push(item);
    const breadcrumb: LayoutScopeNode[] = [{ id: null, label: "页面" }];
    for (let item = state.scope === null ? undefined : byId.get(state.scope); item; item = byId.get(item.parent!)) {
      breadcrumb.splice(1, 0, { id: item.id, label: this.label(item) });
    }
    const placements: DesignPlacement[] = items.map(item => {
      const scope = [];
      for (let parent = byId.get(item.parent!); parent; parent = byId.get(parent.parent!)) {
        scope.unshift({ placementId: String(parent.id), label: this.label(parent) });
      }
      return { ...item.bounds, id: String(item.id), type: item.kind, label: this.label(item),
        text: item.comment, scrollY: 0, timestamp: 0, scope: scope.length ? scope : undefined };
    });
    return { ...state, items, tree, breadcrumb, placements };
  }

  label(item: LayoutNodeView) { return item.target?.component?.name || item.text || COMPONENT_MAP[item.kind]?.label || item.kind; }
  isContainer(kind: string) { return LAYOUT_CONTAINER_KINDS.has(kind); }
  toLocalRect(rect: Rect, parentId: number | null): Rect {
    const origin = parentId === null ? { x: 0, y: 0 } : this.bounds(this.layout, parentId);
    return { ...rect, x: rect.x - origin.x, y: rect.y - origin.y };
  }
  moveItem(id: number, rect: Rect, dropParentId?: number | null) {
    // LayoutDraft.reparent preserves global bounds after edit, so drop's rect is
    // expressed in the existing parent's coordinates, including reparent drops.
    return this.run(() => {
      const item = this.layout.state.items.find(item => item.id === id);
      if (!item) throw new Error("找不到布局区块");
      this.layout.drop(id, this.toLocalRect(rect, item.parent), dropParentId);
    });
  }
  resizeItem(id: number, rect: Rect) {
    return this.run(() => {
      const item = this.layout.state.items.find(item => item.id === id);
      if (!item) throw new Error("找不到布局区块");
      this.layout.edit(id, { rect: this.toLocalRect(rect, item.parent) });
    });
  }
  placeComponent(type: string, viewportX: number, viewportY: number, size = DEFAULT_SIZES[type]) {
    const rect = { x: viewportX + scrollX, y: viewportY + scrollY, ...size };
    return this.run(() => this.layout.place(type, this.toLocalRect(rect, this.layout.state.scope), COMPONENT_MAP[type]?.label || type));
  }
  updateNote(id: number, comment: string) { return this.run(() => this.layout.edit(id, { comment })); }
  reparentItem(id: number, parentId: number | null, beforeId?: number | "end") { return this.run(() => this.layout.reparent(id, parentId, beforeId)); }
  enterScope(id: number | null) { return this.run(() => this.layout.enter(id)); }
  selectItem(id: number | null) { return this.run(() => this.layout.select(id)); }
  removeItem(id: number) { return this.run(() => this.layout.remove(id)); }
  setMode(mode: string) { return this.run(() => this.layout.mode(mode)); }
}
