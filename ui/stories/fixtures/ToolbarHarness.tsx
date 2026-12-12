/** @aiPurpose Supply deterministic toolbar state and explicit local-only action intent feedback. */
import React from "react";
import { useState } from "react";
import { ToolbarOverlay } from "../../overlay/toolbar/ToolbarOverlay";
import type { ToolbarActions, ToolbarViewModel } from "../../overlay/toolbar/types";
import { SampleHostPage } from "./SampleHostPage";
import "./stories.css";

export function useToolbar(initial: Partial<ToolbarViewModel> = {}) {
  const [model, setModel] = useState<ToolbarViewModel>({
    visible: true, expanded: true, inert: false, paused: false, mode: "selection", modePanelOpen: false, wireframe: false,
    markersVisible: true, hasContent: true, canClear: true, canOpenLibrary: false, canUseModes: true,
    annotationCount: 3, position: null, copied: false, darkMode: true, settingsOpen: false,
    settings: {
      markerColor: "#3c82f7",
      autoSubmit: false,
      includeImages: true,
      includeReact: true,
      confirmBeforeSend: false,
      blockInteractions: false,
    }, ...initial,
  });
  const [notice, setNotice] = useState("");
  const toggle = (key: "expanded" | "paused" | "modePanelOpen" | "markersVisible" | "darkMode" | "settingsOpen") => setModel(v => ({ ...v, [key]: !v[key] }));
  const mode = (mode: ToolbarViewModel["mode"]) => setModel(v => ({ ...v, mode: v.mode === mode ? "selection" : mode, modePanelOpen: true, paused: false }));
  const actions: ToolbarActions = {
    onToggleExpanded: () => toggle("expanded"), onTogglePause: () => toggle("paused"),
    onToggleStructure: () => mode("structure"), onToggleLayout: () => mode("layout"), onToggleDrawing: () => mode("drawing"),
    onSelectMode: () => { setModel(v => ({ ...v, mode: "selection", modePanelOpen: false, paused: false })); },
    onToggleModePanel: () => toggle("modePanelOpen"), onToggleWireframe: () => setModel(v => ({ ...v, wireframe: !v.wireframe })),
    onUndoInk: () => setNotice("已撤销笔迹"), onBeginRegion: () => { mode("region"); setNotice("拖动页面以选择截图区域"); },
    onCaptureVisible: () => setNotice("已请求截图 · fixture only，未执行浏览器捕获"),
    onFinish: () => { setModel(v => ({ ...v, paused: false, expanded: false })); setNotice("已请求保存 · fixture only，未发布"); },
    onToggleMarkers: () => toggle("markersVisible"),
    onCopy: () => { setModel(v => ({ ...v, copied: true })); setNotice("已请求复制反馈 · fixture only，未写入剪贴板"); },
    onOpenSend: () => setNotice("准备发送反馈"),
    onClear: () => { setModel(v => ({ ...v, annotationCount: 0, hasContent: false, canClear: false })); setNotice("已清除全部标注"); },
    onOpenLibrary: () => setNotice("素材库"), onToggleSettings: () => toggle("settingsOpen"), onToggleTheme: () => toggle("darkMode"),
    onSettingsChange: patch => setModel(v => ({ ...v, settings: { ...v.settings, ...patch } })),
    onMove: position => setModel(v => ({ ...v, position })),
  };
  return { model, setModel, actions, notice, setNotice };
}

export function ToolbarHarness({ initial }: { initial?: Partial<ToolbarViewModel> }) {
  const { model, actions, notice } = useToolbar(initial);
  return <><SampleHostPage />
    {model.markersVisible && model.hasContent && <div className="story-markers" aria-label="示例批注标记">{[1, 2, 3].map(id => <span className="story-marker" key={id} aria-label={`批注标记 ${id}`}>{id}</span>)}</div>}
    <ToolbarOverlay model={model} actions={actions} />{notice && <output data-story-harness="true" className="story-notice">{notice}</output>}</>;
}
