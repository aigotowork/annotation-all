import React from "react";
import { useState } from "react";
import { AnnotationPopup, HelpTooltip, Switch } from "../../design-system";
import { SampleHostPage } from "../fixtures/SampleHostPage";
import "../fixtures/stories.css";

export default {
  title: "01-Design-System/Primitives",
  subcomponents: { Switch, HelpTooltip, AnnotationPopup },
  parameters: { docs: { description: { component: `Small interaction units reused by the annotation overlays. The popup keeps the comment beside its target; Switch expresses a binary preference; HelpTooltip provides contextual detail.

**Prerequisite:** open each popup in Preview so its fixed position has viewport space. **Manual review:** operate the named state below and observe the local control or output. **Fixture boundary:** the target name and selected text are supplied examples. Submit/delete/cancel callbacks affect only this mount; no page selection, library write or marker persistence occurs. Light popup uses the real lightMode prop; other overlays use their own darkMode model, not the Storybook background color.` } } },
};
function SwitchGallery() {
  const [checked, setChecked] = useState(false);
  return <div className="story-sheet"><h1>Switch</h1><div className="story-grid">
    <label className="story-tile"><Switch aria-label="Unchecked switch" checked={checked} onChange={event => setChecked(event.target.checked)} />Unchecked / interactive</label>
    <label className="story-tile"><Switch aria-label="Checked switch" defaultChecked />Checked</label>
    <label className="story-tile"><Switch aria-label="Disabled switch" disabled checked onChange={() => {}} />Disabled</label>
  </div></div>;
}
function Popup({ edit = false, light = false }: { edit?: boolean; light?: boolean }) {
  const [open, setOpen] = useState(true);
  const [result, setResult] = useState("");
  return <div data-theme={light ? "light" : "dark"}><SampleHostPage />
    {!open && <div data-story-harness="true"><button className="story-diagnostics" onClick={() => setOpen(true)}>重新打开批注</button></div>}
    {open && <AnnotationPopup element="OrderRow" initialValue={edit ? "请增加状态与订单信息之间的间距。" : ""} lightMode={light}
      selectedText="待发货" style={{ position: "fixed", left: "50%", top: 300 }} submitLabel={edit ? "保存" : "添加"}
      onSubmit={text => { setResult(text); setOpen(false); }} onCancel={() => setOpen(false)}
      onDelete={edit ? () => { setResult("Deleted"); setOpen(false); } : undefined} />}
    {result && <output data-story-harness="true" className="story-notice">{result}</output>}
  </div>;
}
export const SwitchStates = { parameters: { docs: { description: { story: "Toggle Unchecked by pointer or keyboard: its checked appearance follows the input. Compare the initially checked control and the disabled checked control; disabled remains unavailable. These are native checkbox-based Switch states, with local state only." } } }, render: () => <SwitchGallery /> };
export const HelpTooltipPreview = { parameters: { docs: { description: { story: "悬停或聚焦字段旁的问号，查看发送范围说明。" } } }, render: () => <div className="story-sheet"><div className="story-field"><div className="story-field-label"><label htmlFor="feedback-summary">反馈摘要</label><HelpTooltip content="批注仅保存在当前页面，发送前可选择包含图片和 React 快照。" /></div><input id="feedback-summary" defaultValue="调整订单状态间距" /></div></div> };
export const AnnotationPopupCreate = { parameters: { docs: { description: { story: "Start with an empty OrderRow comment and selected text 待发货. Enter a comment and choose Add: the popup closes and the submitted text appears below. Cancel closes without submitting; New annotation reopens it. Empty-text validation belongs to the real popup." } } }, render: () => <Popup /> };
export const AnnotationPopupEdit = { parameters: { docs: { description: { story: "Start from the supplied spacing comment. Edit and Save to display the new text, or Delete to display Deleted; both close the popup. Reopening restores the supplied initial text rather than loading a stored resource." } } }, render: () => <Popup edit /> };
export const AnnotationPopupLight = { parameters: { docs: { description: { story: "Repeat create/submit/cancel in the supported lightMode popup. Check text, selected-text context and action contrast against the light surface. This changes this popup and fixture sheet only." } } }, render: () => <Popup light /> };
