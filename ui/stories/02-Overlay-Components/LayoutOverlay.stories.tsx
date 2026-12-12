import React from "react";
import { LayoutHarness } from "../fixtures/LayoutHarness";
import { expect, waitFor } from "storybook/test";
import { manualPlay } from "../fixtures/manual-play";
export default {
  title: "02-Overlay-Components/LayoutOverlay",
  component: LayoutHarness,
  args: { wireframe: false, scoped: false, noteOpen: false },
  argTypes: {
    wireframe: { control: "boolean", description: "Initial LayoutDraft mode. Remount to recreate the draft in this mode." },
    scoped: { control: "boolean", description: "Initially enter Section (id 2); child coordinates remain container-local." },
    noteOpen: { control: "boolean", description: "Initially show the local Section annotation popup." },
  },
  parameters: { docs: { description: { component: `Compose page elements and placeholder blocks while preserving nesting and scope. The production palette/tree/canvas uses a real LayoutDraft through LayoutDraftAdapter: one page element, a Section and its Button child.

**Prerequisite:** open Preview at a desktop-sized viewport and scroll to Section when needed. **Manual steps:** select Section/Button in the tree, enter/leave Section, edit a block and compare page/wireframe modes. **Expected:** selection, scoped tree and canvas reflect local draft operations; child coordinates remain relative to their parent. **Boundary:** import/pick reports a fixture notice rather than selecting arbitrary DOM. No layout is published or exported here. Toolbar mode/theme state is local; background color alone does not change darkMode.` } } },
};
export const PageModeWithNestedContainer = { args: { wireframe: false, scoped: false }, parameters: { docs: { description: { story: "Start in page mode with Section selected. Inspect its nested Button, change a block's text or rectangle and observe the matching canvas/tree update. Remount restores the original draft." } } } };
export const ScopedInsideSection = { args: { scoped: true }, parameters: { docs: { description: { story: "Start inside Section. Navigate back to the root and re-enter the container; compare the scope breadcrumb/tree and Button's parent relationship. Placement and editing stay in this in-memory draft." } } } };
export const WireframeMode = { args: { wireframe: true }, parameters: { docs: { description: { story: "Start with the same nested draft in wireframe mode. Switch to page mode and back; the layout items remain the same while the page presentation changes. This does not simulate a separate exported wireframe document." } } } };
export const TargetNotePopoverOpen = {
  args: { noteOpen: true },
  play: manualPlay(async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByRole("dialog", { name: "批注：区块" })).toBeVisible());
    await expect(canvas.getByRole("button", { name: "添加" })).toBeEnabled();
  }),
};
export const PlaceAndRemoveBlock = {
  play: manualPlay(async ({ canvas, userEvent, canvasElement }) => {
    const initial = canvasElement.querySelectorAll("[data-design-placement]").length;
    await userEvent.click(canvas.getByRole("button", { name: "Card" }));
    const surface = canvasElement.querySelector<HTMLElement>("[data-layout-canvas]")!;
    surface.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0, clientX: 400, clientY: 250 }));
    window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0, clientX: 400, clientY: 250 }));
    await waitFor(() => expect(canvasElement.querySelectorAll("[data-design-placement]")).toHaveLength(initial + 1));
    await userEvent.click(canvas.getByRole("button", { name: "删除 Card" }));
    await waitFor(() => expect(canvasElement.querySelectorAll("[data-design-placement]")).toHaveLength(initial));
  }),
};
