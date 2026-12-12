export interface StructureViewModel {
  visible: boolean;
  active: boolean;
  hovered: string | null;
  focused: string | null;
  depth: number;
  components: Array<{ id: string; name: string; source?: string | null; host?: StructureRect | null }>;
  tree: Array<{ id: string; parent: string | null; name: string; level: number; host?: StructureRect | null }>;
  highlightRect: StructureRect | null;
  darkMode: boolean;
  dom?: Array<{ tag: string; id: string | null }>;
  canAnnotate?: boolean;
  toolbarPosition?: { x: number; y: number } | null;
}
export interface StructureRect { x: number; y: number; width: number; height: number }
export interface StructureActions {
  onClose?(): void;
  onFocus(id: string): void;
  onReturnToFullPath(): void;
  onSetDepth(depth: number): void;
  onAnnotate(): void;
}
