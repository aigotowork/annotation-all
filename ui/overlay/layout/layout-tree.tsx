import { useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, DragEvent } from "react";
import type { LayoutContainer, LayoutScopePath } from "./types";
import { containerKey, LayoutScope, placementContainer } from "./layout-scope";
import { COMPONENT_MAP, type DesignPlacement } from "./types";
import styles from "./styles.module.scss";

type TreeNode = {
  label: string;
  placement?: DesignPlacement;
  path?: LayoutScopePath;
  children: Map<string, TreeNode>;
};
type DropZone = "before" | "inside" | "after";

export function LayoutTree({
  scope,
  placements,
  selection,
  deemphasized = false,
  onMove,
  onEnter,
  onSelect,
}: {
  scope: LayoutScope;
  placements: DesignPlacement[];
  selection: { placements: ReadonlySet<string> };
  deemphasized?: boolean;
  onMove: (
    id: string,
    path?: LayoutScopePath,
    relative?: { id: string; after: boolean },
  ) => boolean;
  onEnter: (path?: LayoutScopePath) => void;
  onSelect: (item: DesignPlacement) => void;
}) {
  const [dragging, setDragging] = useState<string>();
  const [target, setTarget] = useState<{ key: string; zone: DropZone }>();
  const [hovered, setHovered] = useState(false);
  const [focusVisible, setFocusVisible] = useState(false);
  const [openedByPress, setOpenedByPress] = useState(false);
  const listId = useId();
  const railRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const expanded = hovered || focusVisible || openedByPress || !!dragging;

  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const enter = (event: PointerEvent) => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") setHovered(true);
    };
    const leave = () => setHovered(false);
    rail.addEventListener("pointerenter", enter);
    rail.addEventListener("pointerleave", leave);
    return () => {
      rail.removeEventListener("pointerenter", enter);
      rail.removeEventListener("pointerleave", leave);
    };
  }, []);

  useLayoutEffect(() => {
    const list = listRef.current;
    const selected = list?.querySelector<HTMLElement>('[data-selected="true"]');
    if (!list || !selected) return;
    const viewport = list.getBoundingClientRect();
    const row = selected.getBoundingClientRect();
    if (row.top < viewport.top) list.scrollTop += row.top - viewport.top;
    else if (row.bottom > viewport.bottom) list.scrollTop += row.bottom - viewport.bottom;
  }, [selection, expanded]);

  useLayoutEffect(() => {
    if (!openedByPress) return;
    const dismiss = (event: PointerEvent) => {
      if (railRef.current && !event.composedPath().includes(railRef.current)) {
        setOpenedByPress(false);
      }
    };
    scope.document.addEventListener("pointerdown", dismiss, true);
    return () => scope.document.removeEventListener("pointerdown", dismiss, true);
  }, [openedByPress, scope.document]);

  const root: TreeNode = { label: "页面", children: new Map() };

  const ensureContainer = (parent: TreeNode, container: LayoutContainer): TreeNode => {
    const key = containerKey(container)!;
    const existing = parent.children.get(key);
    if (existing) return existing;
    const node: TreeNode = {
      label: container.label,
      path: [...(parent.path ?? []), container],
      children: new Map(),
    };
    parent.children.set(key, node);
    return node;
  };

  for (const placement of placements) {
    const parent = (placement.scope ?? []).reduce(ensureContainer, root);
    const container = placementContainer(placement);
    const node: TreeNode = container
      ? ensureContainer(parent, container)
      : {
          label: placement.label || COMPONENT_MAP[placement.type]?.label || placement.type,
          children: new Map<string, TreeNode>(),
        };
    node.placement = placement;
    if (!container) parent.children.set(`placement:${placement.id}`, node);
  }

  const order = new Map(placements.map((placement, index) => [placement.id, index]));
  const finish = () => {
    setDragging(undefined);
    setTarget(undefined);
  };

  const selectedPlacement = placements.find((p) => selection.placements.has(p.id));
  const currentSummary =
    selectedPlacement?.label ??
    (selectedPlacement ? COMPONENT_MAP[selectedPlacement.type]?.label || selectedPlacement.type : null) ??
    scope.path?.at(-1)?.label ??
    "页面";

  const renderNode = (node: TreeNode, key: string, parentPath?: LayoutScopePath, depth = 0) => {
    const { placement, path } = node;
    const item = placement;
    const selected = !!item && selection.placements.has(item.id);
    const isCurrentScope = scope.key === containerKey(path?.at(-1));
    const canEnter = !!path || node === root;
    const children = [...node.children].sort(
      ([, a], [, b]) =>
        (a.placement ? order.get(a.placement.id)! : -1) -
        (b.placement ? order.get(b.placement.id)! : -1),
    );

    const destination = (event: DragEvent) => {
      if (!dragging || placement?.id === dragging) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const fraction = (event.clientY - rect.top) / rect.height;
      const zone: DropZone =
        canEnter && (!placement || (fraction >= 0.25 && fraction <= 0.75))
          ? "inside"
          : fraction < 0.5
            ? "before"
            : "after";
      if (zone !== "inside" && !placement) return;
      const nextPath = zone === "inside" ? path : parentPath;
      if (nextPath?.some((container) => container.placementId === dragging)) return;
      return { zone, nextPath };
    };

    return (
      <li key={key}>
        <div
          className={styles.layoutTreeRow}
          data-layout-tree-row={key}
          data-selected={selected}
          data-current-scope={isCurrentScope}
          style={{ "--tree-depth": depth } as CSSProperties}
          data-container={canEnter}
          data-drop-zone={target?.key === key ? target.zone : undefined}
          draggable={!!placement}
          onDragStart={
            placement
              ? (event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", placement.id);
                  setDragging(placement.id);
                }
              : undefined
          }
          onDragEnd={finish}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setTarget((current) => (current?.key === key ? undefined : current));
            }
          }}
          onDragOver={(event) => {
            const next = destination(event);
            if (!next) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            if (target?.key !== key || target.zone !== next.zone) {
              setTarget({ key, zone: next.zone });
            }
          }}
          onDrop={(event) => {
            const next = destination(event);
            if (!next || !dragging) return;
            event.preventDefault();
            onMove(
              dragging,
              next.nextPath,
              next.zone === "inside"
                ? undefined
                : { id: placement!.id, after: next.zone === "after" },
            );
            finish();
          }}
        >
          <span className={styles.layoutTreeDot} aria-hidden="true" />
          {item ? (
            <button
              type="button"
              className={styles.layoutTreeLabel}
              aria-label={`选中 ${node.label}`}
              aria-pressed={selected}
              onClick={() => onSelect(item)}
            >
              {node.label}
            </button>
          ) : (
            <button
              type="button"
              className={styles.layoutTreeLabel}
              aria-label={`查看 ${node.label}`}
              aria-current={isCurrentScope ? "location" : undefined}
              onClick={() => onEnter(path)}
            >
              {node.label}
            </button>
          )}
          {item && canEnter && (
            <button
              type="button"
              className={styles.layoutTreeEnter}
              aria-label={`进入 ${node.label}`}
              title={`进入 ${node.label}`}
              onClick={() => onEnter(path)}
            >
              ↳
            </button>
          )}
        </div>
        {children.length > 0 && (
          <ul className={styles.layoutTreeSublist}>
            {children.map(([childKey, child]) => renderNode(child, childKey, path, depth + 1))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <nav
      ref={railRef}
      aria-label="组件树"
      className={`${styles.layoutTree} ${deemphasized ? styles.deemphasized : ""}`}
      data-feedback-toolbar
      data-expanded={expanded}
      data-layout-tree
      onFocus={(event) =>
        setFocusVisible(
          listRef.current?.contains(event.target) === true &&
            event.target.matches(":focus-visible"),
        )
      }
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocusVisible(false);
          setOpenedByPress(false);
        }
      }}
    >
      <button
        type="button"
        className={styles.layoutTreeToggle}
        aria-label={expanded ? "组件树" : `${currentSummary}（组件树）`}
        aria-controls={listId}
        aria-expanded={expanded}
        onClick={() => {
          if (!hovered) setOpenedByPress((open) => !open);
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          width="15"
          height="15"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
        >
          <path d="M3.5 3v9.5h3M3.5 7.5h3M8 7.5h4M8 12.5h4" strokeLinecap="round" />
          <circle cx="3.5" cy="3" r="1.5" fill="currentColor" stroke="none" />
        </svg>
        <span className={styles.layoutTreeToggleText}>
          {expanded ? "组件树" : currentSummary}
        </span>
      </button>
      <ul ref={listRef} id={listId} className={styles.layoutTreeList} aria-label="布局组件">
        {renderNode(root, "page")}
      </ul>
    </nav>
  );
}
