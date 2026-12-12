import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { ComparisonBoard } from "../fixtures/ComparisonBoard";
import { manualPlay } from "../fixtures/manual-play";

const meta = {
  component: ComparisonBoard,
  tags: ["ai-generated"],
  parameters: { docs: { description: { component: `Compare related production states in one artboard before reviewing isolated overlays: Switch off/on/disabled, dark create and light edit popups, active and paused toolbars.

**Prerequisite:** open Preview with enough room for the board; scroll to compare the lower toolbar samples. **Manual steps:** change Accent to a valid CSS color, adjust Surface and Panel radius, toggle Interactive, then Reset tokens. **Expected:** variable-consuming samples update together, including the ShadowRoot Switch; reset restores #60a5fa, #262626 and 10px. Popup submissions appear in the board output.

**Fixture boundary:** tokens are scoped to this mount; this is not a global theme editor. Toolbar and popup callbacks stay local and do not persist extension settings.` } } },
} satisfies Meta<typeof ComparisonBoard>;
export default meta;
type Story = StoryObj<typeof meta>;
export const StatesAndStyles: Story = {
  parameters: { docs: { description: { story: "Start with this untouched comparison. Inspect the checked, unchecked and disabled Switch samples alongside create/edit and active/paused states. Use the in-board controls for local experiments; remount to reset all local interaction state." } } },
};
export const CssCheck: Story = {
  parameters: { docs: { description: { story: "Explicit interaction check: start with canonical blue, change Accent to #16754b, reset, then toggle Interactive off. Run the play function from Interactions when ready; it asserts computed track colors and checked state. Token reset does not reset the separate Interactive checkbox state." } } },
  play: manualPlay(async ({ canvas, userEvent }) => {
    const input = canvas.getByRole("checkbox", { name: "Interactive switch" });
    const track = input.parentElement!;
    await expect(getComputedStyle(track).backgroundColor).toBe("rgb(96, 165, 250)");
    const color = canvas.getByLabelText("Accent token");
    await userEvent.clear(color);
    await userEvent.type(color, "#16754b");
    await waitFor(() => expect(getComputedStyle(track).backgroundColor).toBe("rgb(22, 117, 75)"));
    await userEvent.click(canvas.getByRole("button", { name: "Reset tokens" }));
    await waitFor(() => expect(getComputedStyle(track).backgroundColor).toBe("rgb(96, 165, 250)"));
    await userEvent.click(input);
    await expect(input).not.toBeChecked();
  }),
};
