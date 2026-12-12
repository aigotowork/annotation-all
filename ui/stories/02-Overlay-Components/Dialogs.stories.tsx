import React from "react";
import type { StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { DialogsHarness } from "../fixtures/DialogsHarness";
import { manualPlay } from "../fixtures/manual-play";
export default {
  title: "02-Overlay-Components/Dialogs",
  component: DialogsHarness,
  args: { initial: "share", journey: false },
  argTypes: {
    initial: { control: "select", options: ["none", "share", "diagnostic", "review"], description: "Dialog shown on mount; remount to reopen after dismissal. Review shows the supplied cross-page scope without sending." },
    journey: { control: false, description: "Additional launcher composition belongs to J4." },
  },
  parameters: { docs: { description: { component: `Review the cross-page feedback scope and active read-only delivery policy before sending, or inspect a diagnostic JSON snapshot in a separate bounded dialog. Both use production dialog components over the sample page.

**Prerequisite:** open a single story in Preview. **Expected:** close/cancel dismisses the dialog; remount restores its initial state. **Fixture boundary:** the two-page workspace and React JSON are fixed examples. Delivery policy is configured in toolbar settings and displayed read-only here; confirmation only records the policy in a local notice and does not publish, capture attachments or contact an agent. Theme follows the fixture toolbar model's darkMode.` } } },
};
export const ShareFeedbackDialogDefault: StoryObj<typeof DialogsHarness> = {
  args: { initial: "share" },
  parameters: { docs: { description: { story: "Review both supplied page entries and the active read-only delivery policy summary, then confirm. The dialog closes and a local notice reports the policy values. Cancel should close with no confirmation notice. The notice wording is fixture feedback, not transport evidence." } } },
  play: manualPlay(async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("heading", { name: "发送证据 · #122" })).toBeVisible();
    await expect(canvas.getByRole("note", { name: "发送策略" })).toHaveTextContent("发送策略：包含图片和文件 · 包含 React 诊断（可在设置中修改）");
    await expect(canvas.queryByRole("checkbox")).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "确认发送" }));
    await expect(canvas.queryByRole("dialog")).not.toBeInTheDocument();
    await expect(canvas.getByText(/已确认发送 · 图片和文件 包含 · React 诊断 包含/)).toBeInTheDocument();
  }),
};
export const DiagnosticDialogPreview = { args: { initial: "diagnostic" }, parameters: { docs: { description: { story: "Inspect the OrderRow diagnostic JSON, including source path and annotation context, then close. The payload is supplied text; no live React snapshot is collected. Remount to inspect again." } } } };
export const ElementDetails: StoryObj<typeof DialogsHarness> = {
  args: { initial: "diagnostic", content: JSON.stringify({
      details: { classes: ["order-row", "pending"], attributes: { class: "order-row pending" },
        inlineStyle: "color: navy", computedStyle: { color: "rgb(0, 0, 128)" }, properties: {} },
  }, null, 2) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText("查看原始 JSON"));
    await expect(canvas.getByText(/computedStyle/)).toBeVisible();
    await expect(canvas.queryByText(/"diagnostic"/)).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "关闭预览" }));
    await expect(canvas.queryByRole("dialog")).not.toBeInTheDocument();
  },
};
