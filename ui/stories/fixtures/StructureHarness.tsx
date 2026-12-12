/** @aiPurpose Combine measured fixture DOM outlines with local component inspection and comments. */
import React from "react";
import { useLayoutEffect, useState } from "react";
import { AnnotationPopup } from "../../design-system";
import { ComponentStructureOverlay } from "../../overlay/structure/ComponentStructureOverlay";
import type { StructureViewModel } from "../../overlay/structure/types";
import { ToolbarOverlay } from "../../overlay/toolbar/ToolbarOverlay";
import { SampleHostPage } from "./SampleHostPage";
import { useToolbar } from "./ToolbarHarness";

/** @aiPurpose Inspect a measured fixture path and edit a local annotation. @aiUsage Enable journey for toolbar controls or noteOpen for the initial editor state. */
export function StructureHarness({ focused = false, journey = false, noteOpen = false }: { focused?: boolean; journey?: boolean; noteOpen?: boolean }) {
  const toolbar = useToolbar({ mode: "structure" });
  const [focus, setFocus] = useState<string | null>(focused ? "portal" : null);
  const [depth, setDepth] = useState(2);
  const [popup, setPopup] = useState(noteOpen);
  const [note, setNote] = useState("");
  const [hosts, setHosts] = useState<Record<string, DOMRect>>({});
  useLayoutEffect(() => {
    const measure = () => {
      const rects: Record<string, DOMRect> = {};
      for (const [id, name] of [["list", "OrderList"], ["portal", "OrderPortal"], ["row", "OrderRow"]]) {
        const element = document.querySelector(`[data-component="${name}"]`);
        if (element) rects[id] = element.getBoundingClientRect();
      }
      setHosts(rects);
    };
    measure(); window.addEventListener("resize", measure); window.addEventListener("scroll", measure);
    return () => { window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure); };
  }, []);
  const entries = [
    { id: "list", parent: null, name: "OrderList", level: 0, host: hosts.list },
    { id: "portal", parent: "list", name: "OrderPortal", level: 1, host: hosts.portal },
    { id: "row", parent: "portal", name: "OrderRow", level: 2, host: hosts.row },
  ];
  const start = Math.max(0, entries.findIndex(entry => entry.id === focus));
  const target = entries.find(entry => entry.id === focus) ?? entries[2];
  const model: StructureViewModel = { visible: toolbar.model.mode === "structure", active: true, hovered: target.name,
    focused: focus, depth, components: entries, tree: entries.slice(start, start + depth + 1), highlightRect: target.host ?? null,
    darkMode: toolbar.model.darkMode, canAnnotate: true, toolbarPosition: toolbar.model.position };
  return <><SampleHostPage />{journey && <ToolbarOverlay model={toolbar.model} actions={toolbar.actions} />}
    <ComponentStructureOverlay model={model} actions={{ onFocus: setFocus, onReturnToFullPath: () => setFocus(null), onSetDepth: setDepth, onAnnotate: () => setPopup(true), onClose: toolbar.actions.onToggleStructure }} />
    {popup && <AnnotationPopup key={target.id} element={target.name} initialValue={note} style={{ position: "fixed", left: (target.host?.x ?? 72) + 28, top: (target.host?.y ?? 210) + 36, zIndex: 100004 }}
      onSubmit={text => { setNote(text); setPopup(false); toolbar.setNotice("批注已保留在当前故事内存 · fixture only"); }} onCancel={() => setPopup(false)} />}
    {toolbar.notice && <output data-story-harness="true" className="story-notice">{toolbar.notice}</output>}
  </>;
}
