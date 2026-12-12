import React from "react";
import { StructureHarness } from "../fixtures/StructureHarness";
export default {
  title: "02-Overlay-Components/ComponentStructure",
  component: StructureHarness,
  args: { focused: false, journey: false },
  argTypes: {
    focused: { control: "boolean", description: "Initial focus on the supplied OrderPortal node. Remount the story to reinitialize local focus." },
    journey: { control: false, description: "Fixture composition option; cross-component toolbar flow is documented in J2." },
  },
  parameters: { docs: { description: { component: `Inspect component ancestry before attaching a comment to the current target. This uses the actual structure overlay with a supplied OrderList → OrderPortal → OrderRow tree and measured sample-page rectangles.

**Prerequisite:** use Preview for the floating inspector and target highlight. **Manual steps:** choose a tree node, adjust depth, focus/return to the full path, then annotate and submit text. **Expected:** the visible subtree/highlight follows the selected focus; submitting closes the local popup and shows a fixture-only notice. **Boundary:** these are contract-shaped fixture nodes, not live React Fiber discovery. Closing the overlay requires remounting this isolated story to reopen it. Theme comes from the local toolbar model's darkMode.` } } },
};
export const InspectedTwoLevels = { args: { focused: false }, parameters: { docs: { description: { story: "Begin with depth 2 and the full supplied ancestry. Select a node and change depth; compare the visible tree and highlighted sample-page rectangle before annotating." } } } };
export const FocusedWithDepthControls = { args: { focused: true }, parameters: { docs: { description: { story: "Begin focused on OrderPortal. Use depth controls and return to the full path to observe focus recovery without losing the sample-page context. No external component lookup is performed." } } } };
