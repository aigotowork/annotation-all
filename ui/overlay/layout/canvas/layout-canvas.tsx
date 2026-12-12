/** @aiPurpose Bind document-space layout edits to cancellable pointer sessions and keyboard commands. */
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { COMPONENT_MAP, DEFAULT_SIZES, type DesignPlacement, type Rect } from "../types";
import type { LayoutScope } from "../layout-scope";
import { LayoutComponentName } from "../layout-component-name";
import { LayoutDropIntent } from "../layout-drop-intent";
import { Wireframe } from "../preview/wireframe";
import { CanvasBounds, AlignmentIndex, resizeDirections, type ResizeDirection, type AlignmentGuide } from "./geometry";
import styles from "../styles.module.scss";

type CanvasProps = {
  placements: DesignPlacement[]; selectedIds: ReadonlySet<string>; activeComponent: string | null;
  onChange(items: DesignPlacement[]): void; onActiveComponentChange(type: string | null): void;
  onSelectionChange(ids: Set<string>, retainOther: boolean): void;
  onPlace?(item: DesignPlacement, x: number, y: number): boolean;
  onDropTargetChange?(parent?: DesignPlacement): void;
  onDropInside?(id: string, parent: DesignPlacement): boolean;
  onDuplicate?(items: DesignPlacement[]): void;
  onInteractionChange?(active: boolean): void;
  onDragMove?(dx: number, dy: number): void;
  onDragEnd?(dx: number, dy: number, committed: boolean): void;
  onDrillDown?(item: DesignPlacement, x: number, y: number): void;
  onNote(item: DesignPlacement): void;
  scope?: LayoutScope; extraSnapRects?: Rect[]; exiting?: boolean; passthrough?: boolean;
  clearingPlacements?: DesignPlacement[]; wireframe?: boolean; noteOpen?: boolean; className?: string;
};
type Point = { x: number; y: number };
type Feedback = { rectangle?: Rect; placing?: boolean; guides?: AlignmentGuide[]; size?: Point & { text: string } };

function boxBetween(start: Point, end: Point): Rect {
  return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) };
}
function documentPoint(event: { clientX: number; clientY: number }): Point {
  return { x: event.clientX + window.scrollX, y: event.clientY + window.scrollY };
}
function screenRect(rect: Rect): CSSProperties {
  return { left: rect.x - window.scrollX, top: rect.y - window.scrollY, width: rect.width, height: rect.height };
}

/** @aiPurpose Edit placements while keeping draft data authoritative. @aiUsage Render only the placements belonging to the current LayoutScope. */
export function LayoutCanvas(props: CanvasProps) {
  const latest = useRef(props);
  latest.current = props;
  const cleanup = useRef<(() => void) | undefined>(undefined);
  const selectedBeforeClick = useRef<string | undefined>(undefined);
  const [feedback, showFeedback] = useState<Feedback>({});
  const [moving, setMoving] = useState(false);

  const stop = () => {
    cleanup.current?.();
    cleanup.current = undefined;
  };
  useEffect(() => stop, []);
  useEffect(() => { if (props.exiting || props.clearingPlacements?.length) stop(); }, [props.exiting, props.clearingPlacements]);

  function track(update: (event: MouseEvent) => void, commit: (event: MouseEvent) => void, cancelled?: () => void) {
    stop();
    const listeners = new AbortController();
    const finish = () => {
      listeners.abort();
      showFeedback({});
      setMoving(false);
      latest.current.onInteractionChange?.(false);
      cleanup.current = undefined;
    };
    cleanup.current = () => { finish(); cancelled?.(); };
    window.addEventListener("mousemove", update, { signal: listeners.signal });
    window.addEventListener("mouseup", event => { commit(event); finish(); }, { signal: listeners.signal });
    window.addEventListener("blur", () => { finish(); cancelled?.(); }, { signal: listeners.signal });
    setMoving(true);
    latest.current.onInteractionChange?.(true);
  }

  function remove(ids: ReadonlySet<string>) {
    latest.current.onSelectionChange(new Set([...latest.current.selectedIds].filter(id => !ids.has(id))), true);
    latest.current.onChange(latest.current.placements.filter(item => !ids.has(item.id)));
  }

  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      const current = latest.current;
      const target = event.composedPath()[0];
      if (target instanceof HTMLElement && (target.isContentEditable || target.matches("input,textarea,select") || target.closest("[data-layout-tree]"))) return;
      if (event.key === "Escape") {
        stop();
        if (current.activeComponent) current.onActiveComponentChange(null);
        else current.onSelectionChange(new Set(), false);
        current.onDropTargetChange?.();
        return;
      }
      if (!current.selectedIds.size) return;
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        remove(current.selectedIds);
        return;
      }
      const vectors: Record<string, Point> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };
      const vector = vectors[event.key];
      if (!vector) return;
      event.preventDefault();
      const step = event.shiftKey ? 20 : 1;
      current.onChange(current.placements.map(item => current.selectedIds.has(item.id)
        ? { ...item, ...new CanvasBounds(item).translate(vector.x * step, vector.y * step) } : item));
    };
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, []);

  function beginBackground(event: ReactMouseEvent) {
    if (event.button !== 0 || props.exiting || props.passthrough || props.noteOpen || (props.scope && !props.scope.accepts(event.clientX, event.clientY))) return;
    if ((event.target as Element).closest("[data-design-placement]")) return;
    event.preventDefault();
    event.stopPropagation();
    const origin = documentPoint(event);
    const kind = props.activeComponent;
    const previousSelection = event.shiftKey ? new Set(props.selectedIds) : new Set<string>();
    if (!kind) props.onSelectionChange(previousSelection, event.shiftKey);
    let rectangle: Rect = { ...origin, width: 0, height: 0 };
    track(next => {
      rectangle = boxBetween(origin, documentPoint(next));
      showFeedback({ rectangle, placing: Boolean(kind), size: kind ? { ...documentPoint(next), text: `${Math.round(rectangle.width)} × ${Math.round(rectangle.height)}` } : undefined });
    }, next => {
      const current = latest.current;
      const dragged = rectangle.width > 5 || rectangle.height > 5;
      if (kind) {
        current.onDropTargetChange?.();
        if (current.scope && !current.scope.accepts(next.clientX, next.clientY)) return;
        const size = DEFAULT_SIZES[kind];
        const bounds = dragged ? { ...rectangle, width: Math.max(24, rectangle.width), height: Math.max(24, rectangle.height) }
          : { x: Math.max(0, origin.x - size.width / 2), y: Math.max(0, origin.y - size.height / 2), ...size };
        const item: DesignPlacement = { ...bounds, id: crypto.randomUUID(), type: kind, timestamp: Date.now(), scrollY: window.scrollY };
        if (current.onPlace) current.onPlace(item, next.clientX, next.clientY);
        else { current.onChange([...current.placements, item]); current.onSelectionChange(new Set([item.id]), false); }
        current.onActiveComponentChange(null);
      } else if (dragged) {
        const area = new CanvasBounds(rectangle);
        current.placements.filter(item => area.intersects(item)).forEach(item => previousSelection.add(item.id));
        current.onSelectionChange(previousSelection, event.shiftKey);
      }
    });
  }

  function beginMove(event: ReactMouseEvent, item: DesignPlacement) {
    if (event.button !== 0 || props.exiting || props.noteOpen) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.detail < 2) selectedBeforeClick.current = props.selectedIds.size === 1 && props.selectedIds.has(item.id) ? item.id : undefined;
    const ids = new Set(props.selectedIds);
    if (event.shiftKey) { if (ids.has(item.id)) ids.delete(item.id); else ids.add(item.id); }
    else if (!ids.has(item.id)) { ids.clear(); ids.add(item.id); }
    props.onSelectionChange(ids, event.shiftKey);
    const selected = props.placements.filter(candidate => ids.has(candidate.id));
    if (!selected.length) return;
    const initial = props.placements;
    const origin = documentPoint(event);
    const group = CanvasBounds.enclosing(selected);
    const index = new AlignmentIndex([...initial.filter(candidate => !ids.has(candidate.id)), ...props.extraSnapRects ?? []]);
    const intent = new LayoutDropIntent(parent => latest.current.onDropTargetChange?.(parent));
    let delta = { x: 0, y: 0 };
    let changed = false;
    let duplicate = false;
    let clones: DesignPlacement[] = [];
    track(next => {
      const position = documentPoint(next);
      const raw = { x: position.x - origin.x, y: position.y - origin.y };
      if (!changed && Math.abs(raw.x) + Math.abs(raw.y) < 3) return;
      changed = true;
      if (next.altKey && !duplicate) {
        duplicate = true;
        clones = selected.map(candidate => ({ ...candidate, id: crypto.randomUUID(), timestamp: Date.now() }));
      }
      const alignment = index.align(group.translate(raw.x, raw.y));
      delta = { x: raw.x + alignment.dx, y: raw.y + alignment.dy };
      const starts = new Map(selected.map(candidate => [candidate.id, candidate]));
      const updated = initial.map(candidate => {
        const start = starts.get(candidate.id);
        return start ? { ...candidate, ...new CanvasBounds(start).translate(delta.x, delta.y) } : candidate;
      });
      latest.current.onChange(updated);
      latest.current.onDragMove?.(delta.x, delta.y);
      intent.update(!duplicate && ids.size === 1 ? props.scope?.placementAt(next.clientX, next.clientY, item.id) : undefined, next.clientX, next.clientY);
      showFeedback({ guides: alignment.guides });
    }, next => {
      const parent = intent.release(changed && !duplicate ? props.scope?.placementAt(next.clientX, next.clientY, item.id) : undefined);
      if (duplicate) latest.current.onDuplicate?.(clones);
      latest.current.onDragEnd?.(delta.x, delta.y, changed);
      if (parent && latest.current.onDropInside?.(item.id, parent)) latest.current.onSelectionChange(new Set(), false);
    }, () => { intent.cancel(); latest.current.onDragEnd?.(delta.x, delta.y, false); });
  }

  function beginResize(event: ReactMouseEvent, item: DesignPlacement, direction: ResizeDirection) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    props.onSelectionChange(new Set([item.id]), true);
    const origin = documentPoint(event);
    const bounds = new CanvasBounds(item);
    const index = new AlignmentIndex([...props.placements.filter(candidate => candidate.id !== item.id), ...props.extraSnapRects ?? []]);
    track(next => {
      const point = documentPoint(next);
      const dx = point.x - origin.x;
      const dy = point.y - origin.y;
      const alignment = index.align(bounds.resize(direction, dx, dy), direction);
      const rectangle = bounds.resize(direction, dx + alignment.dx, dy + alignment.dy);
      latest.current.onChange(latest.current.placements.map(candidate => candidate.id === item.id ? { ...candidate, ...rectangle } : candidate));
      showFeedback({ guides: alignment.guides, size: { ...point, text: `${Math.round(rectangle.width)} × ${Math.round(rectangle.height)}` } });
    }, () => {});
  }

  const classes = [styles.overlay, props.activeComponent && styles.placing, props.passthrough && styles.passthrough, props.exiting && styles.overlayExiting, props.wireframe && styles.wireframe, props.className].filter(Boolean).join(" ");
  return <>
    <div className={classes} data-feedback-toolbar data-layout-canvas data-interacting={moving || undefined}
      onMouseDown={beginBackground} onMouseMove={props.activeComponent ? event => props.onDropTargetChange?.(props.scope?.placementAt(event.clientX, event.clientY)) : undefined}>
      {props.placements.map(item => {
        const selected = props.selectedIds.has(item.id);
        const label = item.label || COMPONENT_MAP[item.type]?.label || item.type;
        return <div key={item.id} data-design-placement={item.id} className={`${styles.placement} ${selected ? styles.selected : ""}`}
          style={{ ...screenRect(item), position: "fixed" }} onMouseDown={event => beginMove(event, item)}
          onDoubleClick={event => {
            if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || props.activeComponent || props.exiting) return;
            if (selectedBeforeClick.current === item.id && selected) props.onDrillDown?.(item, event.clientX, event.clientY);
            else props.onSelectionChange(new Set([item.id]), false);
          }}>
          <LayoutComponentName className={styles.componentName} label={label} hasNote={Boolean(item.text)} onOpen={props.exiting ? undefined : () => props.onNote(item)} />
          <span className={`${styles.placementAnnotation} ${item.text ? styles.annotationVisible : ""}`}>{item.text}</span>
          <div className={styles.placementContent}><Wireframe type={item.type} width={item.width} height={item.height} text={item.type === "heading" ? item.label : item.text} /></div>
          {selected && !props.noteOpen && <span className={styles.placementDimensions}>{Math.round(item.width)} × {Math.round(item.height)}</span>}
          {!props.noteOpen && <button type="button" className={styles.deleteButton} aria-label={`删除 ${label}`} disabled={props.exiting}
            onMouseDown={event => event.stopPropagation()} onClick={() => remove(new Set([item.id]))}>
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
          </button>}
          {!props.noteOpen && resizeDirections.map(direction => <div key={direction}
            className={direction.length === 2 ? `${styles.handle} ${styles[`handle${direction[0].toUpperCase()}${direction.slice(1)}`]}` : `${styles.edgeHandle} ${styles[`edge${direction.toUpperCase()}`]}`}
            onMouseDown={event => beginResize(event, item, direction)} />)}
        </div>;
      })}
    </div>
    {feedback.rectangle && <div data-feedback-toolbar className={feedback.placing ? styles.drawBox : styles.selectBox} style={screenRect(feedback.rectangle)} />}
    {feedback.size && <div data-feedback-toolbar className={styles.sizeIndicator} style={{ left: feedback.size.x - window.scrollX + 12, top: feedback.size.y - window.scrollY + 12 }}>{feedback.size.text}</div>}
    {feedback.guides?.map(guide => <div key={`${guide.axis}-${guide.pos}`} data-feedback-toolbar className={styles.guideLine}
      style={guide.axis === "x" ? { position: "fixed", left: guide.pos - window.scrollX, top: 0, width: 1, bottom: 0 } : { position: "fixed", top: guide.pos - window.scrollY, left: 0, right: 0, height: 1 }} />)}
  </>;
}
