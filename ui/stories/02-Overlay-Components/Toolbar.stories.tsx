import React from "react";
import { ToolbarHarness } from "../fixtures/ToolbarHarness";
import { expect } from "storybook/test";
import { manualPlay } from "../fixtures/manual-play";
export default {
  title: "02-Overlay-Components/Toolbar",
  component: ToolbarHarness,
  argTypes: { initial: { control: false, description: "Partial ToolbarViewModel used once by the local useToolbar state initializer. Each named story supplies a deliberate initial state; remount to reset." } },
  parameters: { docs: { description: { component: `The toolbar keeps annotation session actions available over the page: pause/resume, selection modes, marker visibility, settings and finish/copy/send intents. This is the production ToolbarOverlay driven by the local useToolbar model/actions.

**Prerequisite:** use a single Preview for viewport-positioned controls. **Manual steps:** expand if collapsed, pause/resume, toggle markers, inspect modes and settings. **Expected:** button availability, pressed states and local notices follow the model. **Fixture boundary:** capture/copy/save/send wording is callback feedback only; no native capture, clipboard or persistence occurs. LightTheme sets the real model darkMode=false; the settings theme action changes that local model. Storybook's background is independent.` } } },
};
export const CollapsedWithBadge = { parameters: { docs: { description: { story: "Begin collapsed with three annotations. Expand the toolbar and inspect the available actions; collapse again to recover the compact badge." } } }, render: () => <ToolbarHarness initial={{ expanded: false }} /> };
export const ExpandedDefault = { parameters: { docs: { description: { story: "Begin active in selection mode. Operate markers/settings and observe pressed states or notices. The sample page is visual context; arbitrary page element selection is not wired in this isolated story." } } }, render: () => <ToolbarHarness /> };
export const PausedState = { parameters: { docs: { description: { story: "Begin paused: mode controls are unavailable. Resume to enable layout/structure/drawing again. The paused state remains local to the toolbar model." } } }, render: () => <ToolbarHarness initial={{ paused: true }} /> };
export const DrawModeActive = { parameters: { docs: { description: { story: "Inspect the active drawing-mode toolbar and undo intent. Toggle drawing to return to selection. This harness does not attach a page ink canvas; undo only reports its callback." } } }, render: () => <ToolbarHarness initial={{ mode: "drawing" }} /> };
export const LayoutModeWireframe = { name: "Layout Mode · Wireframe Indicator", parameters: { docs: { description: { story: "Inspect the layout/wireframe indicator and active mode treatment. Toggle layout to return to selection. Only the toolbar model is mounted here; use LayoutOverlay or J3 for the actual nested layout canvas and wireframe switch." } } }, render: () => <ToolbarHarness initial={{ mode: "layout", wireframe: true }} /> };
export const SettingsPanelOpen = {
  parameters: { docs: { description: { story: "Start with the settings panel open. Toggle delivery policy switches (include images/files, include React diagnostics, auto-submit, confirm scope before send), marker color and theme, then close/reopen the panel: local settings remain during this mount. Remount restores defaults; extension storage is not used." } } },
  render: () => <ToolbarHarness initial={{ settingsOpen: true }} />,
  play: manualPlay(async ({ canvas, userEvent }) => {
    const includeImages = canvas.getByRole("checkbox", { name: "包含图片和文件" });
    const includeReact = canvas.getByRole("checkbox", { name: "包含 React 诊断" });
    const autoSubmit = canvas.getByRole("checkbox", { name: "自动发送" });
    const confirmBeforeSend = canvas.getByRole("checkbox", { name: "发送前确认范围" });
    await expect(includeImages).toBeChecked();
    await expect(includeReact).toBeChecked();
    await expect(autoSubmit).not.toBeChecked();
    await expect(confirmBeforeSend).not.toBeChecked();
    await userEvent.click(includeImages);
    await userEvent.click(confirmBeforeSend);
    await expect(includeImages).not.toBeChecked();
    await expect(confirmBeforeSend).toBeChecked();
  }),
};
export const LightTheme = { parameters: { docs: { description: { story: "Inspect the real toolbar with darkMode=false. Open settings and use its theme action to compare local dark/light appearance. This does not restyle the sample host page or all Docs previews." } } }, render: () => <ToolbarHarness initial={{ darkMode: false }} /> };
export const EmptyDraft = { parameters: { docs: { description: { story: "Begin with zero annotations, no content and no clear capability. Compare content-dependent action availability against Expanded Default. This is an initial-state snapshot, not an emptied persisted workspace." } } }, render: () => <ToolbarHarness initial={{ hasContent: false, canClear: false, annotationCount: 0 }} /> };
export const CapturingInert = { parameters: { docs: { description: { story: "Inspect the inert toolbar state used during capture. Controls remain unavailable while inert=true; no real capture is running and it will not finish automatically. Open Expanded Default to inspect the available state." } } }, render: () => <ToolbarHarness initial={{ inert: true }} /> };
export const PauseResumeAndMarkers = { parameters: { docs: { description: { story: "Manually pause, check that layout is disabled, resume, then hide markers and inspect the pressed/label state. Run Interactions explicitly to execute those assertions. The sample-page markers themselves are not a live extension marker layer." } } }, render: () => <ToolbarHarness />, play: manualPlay(async ({ canvas, userEvent }) => {
   await userEvent.click(canvas.getByRole("button", { name: "正在批注，点击暂停" }));
   await userEvent.click(canvas.getByRole("button", { name: "标注工具" }));
   await expect(canvas.getByRole("button", { name: "布局编辑" })).toBeEnabled();
   await userEvent.click(canvas.getByRole("button", { name: "布局编辑" }));
   await expect(canvas.getByRole("button", { name: "布局编辑" })).toHaveAttribute("aria-pressed", "true");
   await userEvent.click(canvas.getByRole("button", { name: "点选网页" }));
  await userEvent.click(canvas.getByRole("button", { name: "隐藏标记" }));
  await expect(canvas.getByRole("button", { name: "显示标记" })).toHaveAttribute("aria-pressed", "true");
  await expect(canvas.queryByLabelText("示例批注标记")).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "显示标记" }));
  await expect(canvas.getByLabelText("示例批注标记")).toBeVisible();
}) };
