export interface ToolbarViewModel {
  visible: boolean;
  expanded: boolean;
  inert: boolean;
  paused: boolean;
  mode: "selection" | "region" | "drawing" | "structure" | "layout";
  modePanelOpen: boolean;
  wireframe: boolean;
  markersVisible: boolean;
  hasContent: boolean;
  canClear: boolean;
  canOpenLibrary: boolean;
  canUseModes: boolean;
  annotationCount: number;
  rootId?: string;
  pageCount?: number;
  position: { x: number; y: number } | null;
  copied: boolean;
  darkMode: boolean;
  settingsOpen: boolean;
  settings: {
    markerColor: string;
    autoSubmit: boolean;
    includeImages: boolean;
    includeReact: boolean;
    confirmBeforeSend: boolean;
    blockInteractions: boolean;
  };
}

export interface ToolbarActions {
  onOpenDraft?(): void;
  onToggleExpanded(): void;
  onTogglePause(): void;
  onToggleStructure(): void;
  onToggleLayout(): void;
  onToggleDrawing(): void;
  onSelectMode(): void;
  onToggleModePanel(): void;
  onToggleWireframe(): void;
  onUndoInk(): void;
  onBeginRegion(): void;
  onCaptureVisible?(): void;
  onFinish(): void;
  onToggleMarkers(): void;
  onCopy(): void;
  onOpenSend(): void;
  onClear(): void;
  onOpenLibrary(): void;
  onToggleSettings(): void;
  onToggleTheme(): void;
  onSettingsChange(patch: Partial<ToolbarViewModel["settings"]>): void;
  onMove(position: { x: number; y: number }): void;
}

export const COLOR_OPTIONS = [
  { value: "#3c82f7", label: "蓝色" },
  { value: "#a78bfa", label: "紫色" },
  { value: "#f59e0b", label: "橙色" },
  { value: "#4ade80", label: "绿色" },
  { value: "#ff6b6b", label: "红色" },
];
