import type { Meta, StoryObj } from "@storybook/react-vite";
import { ImageEditorHarness } from "../fixtures/ImageEditorHarness";

const meta = {
  component: ImageEditorHarness,
  tags: ["ai-generated"],
  args: { broken: false, edited: false },
  argTypes: {
    broken: { control: "boolean", description: "Supply an intentionally invalid PNG to exercise the real decode-error UI." },
    edited: { control: "boolean", description: "Supply an existing rectangle mark and spacing description with the generated image." },
  },
  parameters: { docs: { description: { component: `Review screenshot feedback without extension capture privileges. The native production image editor mounts in its own ShadowRoot with actual overlay CSS and DocumentObject infrastructure.

**Prerequisite:** open the individual Preview; normal DOM Controls/Interactions queries do not automatically enter this ShadowRoot. **Manual steps:** wait for the image, select a drawing tool, add a mark, undo/redo, then save or close. **Expected:** tools and marks update in the editor; save/close produces a fixture status. **Boundary:** the screenshot is a locally generated PNG. Save uses a local callback, not the library or file system. Remount to reopen. The editor uses its production styling; changing the Storybook background is not a theme API.` } } },
} satisfies Meta<typeof ImageEditorHarness>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Loaded: Story = { parameters: { docs: { description: { story: "Start from an unmarked generated order image. Add a rectangle or stroke, observe the mark, undo and redo it, then close or save. Only the status below the ShadowRoot records the callback." } } } };
export const ExistingMarks: Story = { args: { edited: true }, parameters: { docs: { description: { story: "Start with a red rectangle and a supplied spacing description. Inspect/edit the existing marks and compare with Loaded. These marks are initial review data, not restored browser storage." } } } };
export const DecodeError: Story = { args: { broken: true }, parameters: { docs: { description: { story: "The invalid PNG should display the production image-decode failure state. Close the editor, then remount Loaded to recover with valid input; there is no capture retry service in this fixture." } } } };
