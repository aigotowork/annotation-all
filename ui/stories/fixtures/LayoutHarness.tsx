/** @aiPurpose Exercise actual layout domain edits through a local canvas port. */
import React from "react";
import { useState } from "react";
import { LayoutDraftAdapter } from "../../overlay/layout/layout-adapter";
import { LayoutOverlay } from "../../overlay/layout/layout-overlay";
import type { LayoutCanvasPort, Rect } from "../../overlay/layout/types";
import { SampleHostPage } from "./SampleHostPage";
import { ToolbarOverlay } from "../../overlay/toolbar/ToolbarOverlay";
import { useToolbar } from "./ToolbarHarness";
import { LayoutDraft } from "../../../extension/domain/layout-draft.js";
import { useLayoutEffect, useRef } from "react";

type LayoutMeasurements = { target: Rect; section: Rect; button: Rect };

function createPort(notify: () => void, initialWireframe: boolean, scoped: boolean, measured: LayoutMeasurements): LayoutCanvasPort {
  let draft = new LayoutDraft({ mode: initialWireframe ? "wireframe" : "page", sequence: 3, items: [
    { id: 1, kind: "element", parent: null, rect: measured.target, text: "发布清单", target: { kind: "dom-element", component: { name: "OrderList" } } },
    { id: 2, kind: "section", parent: null, rect: measured.section, text: "区块" },
    { id: 3, kind: "button", parent: 2, rect: measured.button, text: "按钮" },
  ] });
  let selected: number | null = 2; let scope: number | null = scoped ? 2 : null;
  const sync = notify;
  return { get state() { return { ...draft.snapshot(), selected, scope }; }, select(id) { selected = id; sync(); }, enter(id) { scope = id; sync(); }, mode(value) { draft = draft.switchMode(value); sync(); },
    place(type, rect, text) { draft = draft.add({ kind: type, parent: scope, rect, text }); selected = draft.snapshot().sequence; sync(); }, edit(id, value) { draft = draft.edit(id, value); sync(); }, drop(id, rect, parent) { draft = draft.edit(id, { rect }); if (parent !== undefined) draft = draft.reparent(id, parent); sync(); }, reparent(id, parent, before) { draft = draft.reparent(id, parent, before); sync(); }, remove(id) { draft = draft.remove(id); if (!draft.snapshot().items.some(item => item.id === selected)) selected = null; if (!draft.snapshot().items.some(item => item.id === scope)) scope = null; sync(); } };
}

export function LayoutHarness({ wireframe = false, scoped = false, noteOpen = false }: { wireframe?: boolean; scoped?: boolean; noteOpen?: boolean }) {
  const [bounds, setBounds] = useState<LayoutMeasurements | null>(null);
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const table = host.current?.querySelector('[data-component="OrderPortal"]');
    const section = host.current?.querySelector('[data-layout-reference="section"]');
    const button = host.current?.querySelector('[data-layout-reference="button"]');
    if (!table || !section || !button) return;
    const targetRect = table.getBoundingClientRect();
    const sectionRect = section.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    setBounds({
      target: { x: targetRect.left + scrollX, y: targetRect.top + scrollY, width: targetRect.width, height: targetRect.height },
      section: { x: sectionRect.left + scrollX, y: sectionRect.top + scrollY, width: sectionRect.width, height: sectionRect.height },
      button: { x: buttonRect.left - sectionRect.left, y: buttonRect.top - sectionRect.top, width: buttonRect.width, height: buttonRect.height },
    });
  }, []);
  return <><div ref={host} className="layout-fixture"><SampleHostPage /><section className="layout-reference" data-layout-reference="section"><button data-layout-reference="button">确认发布</button></section></div>{bounds && <LayoutWorkspace wireframe={wireframe} scoped={scoped} noteOpen={noteOpen} bounds={bounds} />}</>;
}

function LayoutWorkspace({ wireframe, scoped, noteOpen, bounds }: { wireframe: boolean; scoped: boolean; noteOpen: boolean; bounds: LayoutMeasurements }) {
  const [, setVersion] = useState(0);
  const [port] = useState(() => createPort(() => setVersion(v => v + 1), wireframe, scoped, bounds));
  useLayoutEffect(() => {
    if (noteOpen) document.querySelector<HTMLButtonElement>('[aria-label="区块：添加批注"]')?.click();
  }, [noteOpen]);
  const adapter = new LayoutDraftAdapter(port, console.error, (layout, id) => {
    const item = layout.state.items.find(item => item.id === id)!;
    const bounds = { ...item.rect };
    for (let parent = layout.state.items.find(entry => entry.id === item.parent); parent; parent = layout.state.items.find(entry => entry.id === parent!.parent)) {
      bounds.x += parent.rect.x; bounds.y += parent.rect.y;
    }
    return bounds;
  });
  const toolbar = useToolbar({ mode: "layout", wireframe });
  return <><ToolbarOverlay model={{ ...toolbar.model, wireframe: port.state.mode === "wireframe" }} actions={toolbar.actions} />
    {toolbar.model.mode === "layout" && <LayoutOverlay adapter={adapter} pick={() => toolbar.setNotice("已请求选取页面元素 · fixture only，未导入新元素")} />}
    {port.state.items.find(item => item.id === 2)?.comment && <output data-story-harness="true" className="story-notice">区块批注已保留在当前故事内存 · fixture only</output>}
    {toolbar.notice && <output data-story-harness="true" className="story-notice">{toolbar.notice}</output>}
  </>;
}
