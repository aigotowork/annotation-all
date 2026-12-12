export { COMPONENT_REGISTRY, COMPONENT_MAP, DEFAULT_SIZES, LAYOUT_CONTAINER_KINDS } from "../../../extension/domain/layout-components.js";
export type ComponentType = string;
export type Rect = { x: number; y: number; width: number; height: number };
export type LayoutContainer = { placementId: string; label: string; selector?: string };
export type LayoutScopePath = LayoutContainer[];
export type DesignPlacement = Rect & {
  id: string; type: ComponentType; scrollY: number; timestamp: number;
  text?: string; label?: string; scope?: LayoutScopePath;
};
export type LayoutNodeView = {
  id: number; kind: ComponentType; parent: number | null; rect: Rect;
  text: string; comment: string; bounds: Rect; children: LayoutNodeView[];
  target?: { component?: { name?: string } };
};
export type LayoutScopeNode = { id: number | null; label: string };
export type LayoutCanvasState = {
  mode: "page" | "wireframe"; selected: number | null; scope: number | null;
  sequence: number; items: Omit<LayoutNodeView, "bounds" | "children">[];
};
export interface LayoutCanvasPort {
  readonly state: LayoutCanvasState;
  select(id: number | null): void;
  enter(id: number | null): void;
  mode(mode: string): unknown;
  place(type: string, rect: Rect, text: string): unknown;
  edit(id: number, value: { rect?: Rect; comment?: string }): unknown;
  drop(id: number, rect: Rect, parent?: number | null): unknown;
  reparent(id: number, parent: number | null, before?: number | "end"): unknown;
  remove(id: number): unknown;
}
