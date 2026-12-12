import { useEffect, useState } from "react";
import { AnnotationPopup, designSystemCss } from "../../design-system";
import { LayoutCanvas } from "./canvas/layout-canvas";
import { ComponentCatalog } from "./catalog/component-catalog";
import { LayoutNavigation, LayoutScopePreview } from "./layout-navigation";
import { LayoutTree } from "./layout-tree";
import { LayoutScope } from "./layout-scope";
import type { LayoutDraftAdapter } from "./layout-adapter";
import type { DesignPlacement, Rect } from "./types";
import styles, { css as designModeCss } from "./styles.module.scss";
import { css as wireframeCss } from "./preview/wireframe.module.scss";

export const layoutOverlayCss = [designSystemCss, designModeCss, wireframeCss].join("\n");

function computePopupPosition(bounds: Rect): { left: number; top: number } {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const sx = typeof window !== "undefined" ? window.scrollX : 0;
  const sy = typeof window !== "undefined" ? window.scrollY : 0;

  const popupW = Math.min(280, vw - 24);
  const popupH = 212;
  const gap = 12;
  const margin = 12;

  const targetLeft = bounds.x - sx;
  const targetTop = bounds.y - sy;
  const targetRight = targetLeft + bounds.width;
  const targetBottom = targetTop + bounds.height;
  const targetCenterX = targetLeft + bounds.width / 2;

  const clampCenterX = (x: number) =>
    Math.max(margin + popupW / 2, Math.min(vw - margin - popupW / 2, x));
  const clampTop = (y: number) =>
    Math.max(margin, Math.min(vh - margin - popupH, y));

  // 1. Prefer below target (outside target body)
  if (targetBottom + gap + popupH <= vh - margin) {
    return { left: clampCenterX(targetCenterX), top: targetBottom + gap };
  }
  // 2. Above target
  if (targetTop - gap - popupH >= margin) {
    return { left: clampCenterX(targetCenterX), top: targetTop - gap - popupH };
  }
  // 3. Right of target
  if (targetRight + gap + popupW <= vw - margin) {
    return { left: targetRight + gap + popupW / 2, top: clampTop(targetTop) };
  }
  // 4. Left of target
  if (targetLeft - gap - popupW >= margin) {
    return { left: targetLeft - gap - popupW / 2, top: clampTop(targetTop) };
  }
  // 5. Fallback: pick side with most remaining vertical space, clamped to viewport
  const spaceBelow = vh - targetBottom;
  const spaceAbove = targetTop;
  const fallbackTop =
    spaceBelow >= spaceAbove ? targetBottom + gap : targetTop - gap - popupH;
  return { left: clampCenterX(targetCenterX), top: clampTop(fallbackTop) };
}

export function LayoutOverlay({
  adapter,
  pick,
  darkMode = true,
}: {
  adapter: LayoutDraftAdapter;
  pick: () => void;
  darkMode?: boolean;
}) {
  const snapshot = adapter.getSnapshot();
  const [activeComponent, setActiveComponent] = useState<string | null>(null);
  const [noteId, setNoteId] = useState<number | null>(null);
  const wireframe = snapshot.mode === "wireframe";
  const theme = darkMode ? "dark" : "light";

  const path = snapshot.breadcrumb
    .slice(1)
    .map((item) => ({ placementId: String(item.id), label: item.label }));
  const scope = new LayoutScope(document, path.length ? path : undefined, snapshot.placements);
  const owned = snapshot.placements.filter((item) => scope.owns(item));
  const selectedIds = new Set<string>(snapshot.selected === null ? [] : [String(snapshot.selected)]);
  const note = snapshot.items.find((item) => item.id === noteId);
  const noteOpen = Boolean(note);

  const enter = (nextPath?: { placementId: string }[]) =>
    adapter.enterScope(nextPath?.length ? Number(nextPath.at(-1)!.placementId) : null);

  const onChange = (placements: DesignPlacement[]) => {
    for (const item of owned) {
      const next = placements.find((candidate) => candidate.id === item.id);
      if (!next) adapter.removeItem(Number(item.id));
      else if (
        next.x !== item.x ||
        next.y !== item.y ||
        next.width !== item.width ||
        next.height !== item.height
      ) {
        if (next.width === item.width && next.height === item.height) {
          adapter.moveItem(Number(item.id), next);
        } else {
          adapter.resizeItem(Number(item.id), next);
        }
      }
    }
  };

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (noteId !== null) {
        setNoteId(null);
        return;
      }
      if (activeComponent) {
        setActiveComponent(null);
        return;
      }
      const target = event.composedPath()[0] as HTMLElement;
      if (target?.matches("input, textarea, [contenteditable=true]")) return;
      if (snapshot.scope !== null) {
        adapter.enterScope(
          snapshot.items.find((item) => item.id === snapshot.scope)?.parent ?? null,
        );
      }
    };
    document.addEventListener("keydown", escape, true);
    return () => document.removeEventListener("keydown", escape, true);
  }, [noteId, activeComponent, snapshot.scope]);

  const popupPos = note ? computePopupPosition(note.bounds) : null;

  return (
    <div
      data-theme={theme}
      data-layout-mode={wireframe ? "wireframe" : "page"}
      className={`${styles.layoutRoot} ${wireframe ? styles.wireframe : ""}`}
    >
      <div
        className={`${styles.blankCanvas} ${wireframe ? styles.visible : ""}`}
        data-feedback-toolbar
      />
      <LayoutCanvas
        placements={owned}
        onChange={onChange}
        activeComponent={activeComponent}
        onActiveComponentChange={setActiveComponent}
        wireframe={wireframe}
        noteOpen={noteOpen}
        scope={scope}
        selectedIds={selectedIds}
        onPlace={(placement) =>
          adapter.placeComponent(
            placement.type,
            placement.x - scrollX,
            placement.y - scrollY,
            { width: placement.width, height: placement.height },
          )
        }
        onSelectionChange={(ids) => {
          const id = ids.values().next().value;
          if (!id || snapshot.items.some((item) => String(item.id) === id)) {
            adapter.selectItem(id ? Number(id) : null);
          }
        }}
        onDuplicate={(items) => items.forEach(item => adapter.placeComponent(item.type, item.x - scrollX, item.y - scrollY, { width: item.width, height: item.height }))}
        onDropInside={(id, parent) => {
          const item = adapter.getSnapshot().items.find((entry) => entry.id === Number(id));
          return !!item && adapter.moveItem(item.id, item.bounds, Number(parent.id));
        }}
        onDrillDown={(item) => {
          if (adapter.isContainer(item.type)) adapter.enterScope(Number(item.id));
        }}
        onNote={(item) => setNoteId(Number(item.id))}
      />
      <LayoutScopePreview
        scope={scope}
        placements={snapshot.placements}
        wireframe={wireframe}
        onNote={(item) => setNoteId(Number(item.id))}
      />
      <LayoutTree
        scope={scope}
        placements={snapshot.placements}
        selection={{ placements: selectedIds }}
        deemphasized={noteOpen}
        onSelect={(item) => adapter.selectItem(Number(item.id))}
        onEnter={enter}
        onMove={(id, nextPath, relative) => {
          const parent = nextPath?.length ? Number(nextPath.at(-1)!.placementId) : null;
          let before: number | "end" | undefined;
          if (relative) {
            const siblings = snapshot.items.filter((item) => item.parent === parent);
            before = relative.after
              ? siblings[siblings.findIndex((item) => String(item.id) === relative.id) + 1]?.id ??
                "end"
              : Number(relative.id);
          }
          return adapter.reparentItem(Number(id), parent, before);
        }}
      />
      <ComponentCatalog
        activeType={activeComponent}
        onSelect={(type) => setActiveComponent((prev) => (prev === type ? null : type))}
        onDragStart={() => {}}
        isDarkMode={darkMode}
        visible
        deemphasized={noteOpen}
        placementCount={snapshot.items.filter((item) => item.kind !== "element").length}
        sectionCount={snapshot.items.filter((item) => item.kind === "element").length}
        onPick={pick}
        onClearPlacements={() => snapshot.tree.forEach((item) => adapter.removeItem(item.id))}
        blankCanvas={wireframe}
        onBlankCanvasChange={(on) => adapter.setMode(on ? "wireframe" : "page")}
        navigation={
          <LayoutNavigation
            scope={scope}
            containers={scope.containers()}
            onEnter={(container) => adapter.enterScope(Number(container.placementId))}
            onReturn={(depth) => enter(path.slice(0, depth))}
          />
        }
      />
      {note && popupPos && (
        <AnnotationPopup
          key={note.id}
          theme={theme}
          element={adapter.label(note)}
          placeholder="输入布局批注…"
          initialValue={note.comment}
          submitLabel={note.comment ? "保存" : "添加"}
          allowEmpty
          style={{
            position: "fixed",
            left: popupPos.left,
            top: popupPos.top,
            zIndex: "var(--ba-z-popup)" as unknown as number,
            pointerEvents: "auto",
          }}
          onSubmit={(comment) => {
            adapter.updateNote(note.id, comment);
            setNoteId(null);
          }}
          onDelete={
            note.comment
              ? () => {
                  adapter.updateNote(note.id, "");
                  setNoteId(null);
                }
              : undefined
          }
          onCancel={() => setNoteId(null)}
        />
      )}
    </div>
  );
}
