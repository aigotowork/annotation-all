/** @aiPurpose Describe the immutable layout aggregate consumed by UI adapters. */
export interface LayoutRect { x: number; y: number; width: number; height: number }
export interface LayoutItem {
  id: number;
  kind: string;
  parent: number | null;
  rect: LayoutRect;
  text: string;
  comment: string;
  target?: { kind: string; component?: { name?: string } };
}
export interface LayoutDraftState { mode: "page" | "wireframe"; sequence: number; items: LayoutItem[] }
export class LayoutDraft {
  constructor(state?: { mode?: "page" | "wireframe"; sequence?: number; items?: (Omit<LayoutItem, "comment"> & { comment?: string })[] });
  snapshot(): LayoutDraftState;
  switchMode(mode: string): LayoutDraft;
  add(item: { kind: string; parent?: number | null; rect: LayoutRect; text?: string; target?: LayoutItem["target"] }): LayoutDraft;
  edit(id: number, changes: { rect?: LayoutRect; text?: string; comment?: string }): LayoutDraft;
  bounds(id: number): LayoutRect;
  reparent(id: number, parent: number | null, before?: number | "end" | null): LayoutDraft;
  remove(id: number): LayoutDraft;
}
