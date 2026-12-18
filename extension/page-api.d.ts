/**
 * Public page API exposed on `window.annotation` when the Annotation All extension is active.
 * All handles are frozen cross-world proxies generated from concrete DocumentObject classes.
 */
export interface ApplicationIdentitySnapshot {
  schemaVersion: 1;
  appId: string;
  displayName: string;
  projectId: string;
}

export type AnnotationTarget = string | { x: number; y: number };

export interface AnnotationSessionState {
  active: boolean;
  paused: boolean;
  capturing: boolean;
  mode: "selection" | "drawing" | "structure" | "layout" | "region";
  ready: boolean;
  url: string;
  rootId: string | null;
  appinfo: ApplicationIdentitySnapshot | null;
  pages: Array<{ url: string; title: string; appinfo: ApplicationIdentitySnapshot | null; version: string }>;
  addresses: Record<string, { rootId: string; localPath: string[] }>;
}

export interface AnnotationSessionHandle {
  readonly state: AnnotationSessionState;
  flush(): Promise<boolean>;
  save(): Promise<{ address: { rootId: string; localPath: string[] }; rootId: string }>;
  submit(options?: { images?: boolean; react?: boolean }): Promise<{
    address: { rootId: string; localPath: string[] };
    rootId: string;
    submissionId: string | null;
  }>;
  delivery(address?: { rootId: string; localPath: string[] }): Promise<Record<string, unknown> | null>;
  decide(
    decision: { round: number; action: "resolve" | "continue" | "retry" | "dispatch" | "reset_session" | "resolve_item" | "reopen_item"; note?: string; feedbackId?: string },
    address?: { rootId: string; localPath: string[] },
  ): Promise<Record<string, unknown>>;
}

export interface AnnotationToolbarHandle {
  togglePause(): void;
  setPaused(active: boolean): boolean;
  setDrawing(active: boolean): void;
  setLayout(active: boolean): void;
  setStructure(active: boolean): void;
}

export interface AnnotationSettingsHandle {
  readonly markersVisible: boolean;
  readonly autoSubmit: boolean;
  readonly includeImages: boolean;
  readonly includeReact: boolean;
  readonly confirmBeforeSend: boolean;
  showMarkers(visible: boolean): void;
}

export interface AnnotationSelectionHandle {
  readonly state: { resource: Record<string, unknown>; connected: boolean; location: "matched" | "ambiguous" | "point" | "missing" } | null;
  select(target: AnnotationTarget): PageAnnotationHandle | null;
}

export interface AnnotationStructureHandle {
  readonly state: Record<string, unknown> | null;
  focus(id: string): void;
  setDepth(depth: number): void;
  returnToFullPath(): void;
  annotate(): PageAnnotationHandle | null;
}

export interface AnnotationLayoutCanvasHandle {
  readonly state: Record<string, unknown>;
  mode(value: "page" | "wireframe"): void;
  select(id: string | null): void;
  enter(id: string | null): void;
  importElement(target: AnnotationTarget): Record<string, unknown>;
  place(kind: string, rect: { x: number; y: number; width: number; height: number }, text?: string): Record<string, unknown>;
  edit(id: string, patch: { rect?: { x: number; y: number; width: number; height: number }; text?: string; comment?: string }): Record<string, unknown>;
  reparent(id: string, parent: string | null, before?: string | null): Record<string, unknown>;
  drop(id: string, rect: { x: number; y: number; width: number; height: number }, parent?: string | null): Record<string, unknown>;
  remove(id: string): boolean;
}

export interface AnnotationLayoutHandle {
  readonly state: { target: string; bounds: Record<string, number>; siblingCount: number; properties: Record<string, string> } | null;
  readonly canvas: AnnotationLayoutCanvasHandle;
  set(property: string, value: string): AnnotationLayoutHandle["state"];
  move(offset: { x: number; y: number }): AnnotationLayoutHandle["state"];
  order(index: number): AnnotationLayoutHandle["state"];
}

export interface AnnotationDrawingHandle {
  readonly state: { active: boolean; strokes: unknown[] };
  undo(): void;
  clear(): void;
}

export interface ImageEditorHandle {
  readonly state: Record<string, unknown>;
  setTool(tool: string): void;
  move(index: number, delta: { dx: number; dy: number }): void;
  undo(): void;
  redo(): void;
  save(): void;
  cancel(): void;
}

export interface AnnotationImagesHandle {
  readonly items: Array<Record<string, unknown>>;
  readonly result: Record<string, unknown> | null;
  readonly active: ImageEditorHandle | null;
  capture(region?: { x: number; y: number; width: number; height: number }): Promise<Record<string, unknown>>;
  open(id: string): ImageEditorHandle;
}

export interface CommentEditorHandle {
  readonly state: {
    comment: string;
    pending: boolean;
    canSave: boolean;
    resources: Array<Record<string, unknown>>;
    styleChanges: Array<Record<string, unknown>>;
    activeResourceId: string | null;
  };
  readonly activeImage: ImageEditorHandle | null;
  setComment(comment: string): void;
  openImage(resourceId: string): ImageEditorHandle;
  save(): boolean;
  cancel(): void;
}

export interface PageAnnotationHandle {
  readonly id: string;
  readonly state: Record<string, unknown>;
  readonly editor: CommentEditorHandle | null;
  open(): CommentEditorHandle;
  update(comment: string): Record<string, unknown>;
  remove(): boolean;
}

export interface AnnotationFeedbackHandle {
  readonly active: PageAnnotationHandle | null;
  list(): Array<Record<string, unknown>>;
  get(id: string): PageAnnotationHandle | null;
  add(target: AnnotationTarget, comment: string): PageAnnotationHandle;
  format(): Promise<string>;
}

export interface AnnotationWorkspaceHandle {
  readonly toolbar: AnnotationToolbarHandle;
  readonly selection: AnnotationSelectionHandle;
  readonly feedback: AnnotationFeedbackHandle;
  readonly structure: AnnotationStructureHandle;
  readonly layout: AnnotationLayoutHandle;
  readonly drawing: AnnotationDrawingHandle;
  readonly images: AnnotationImagesHandle;
  readonly settings: AnnotationSettingsHandle;
  readonly session: AnnotationSessionHandle;
  subscribe(listener: (event: "images" | "workspace") => void): () => void;
}

declare global {
  interface Window {
    readonly annotation?: AnnotationWorkspaceHandle;
    appinfo?: { schemaVersion: 1; appId: string; displayName: string; projectId?: string };
  }
}
