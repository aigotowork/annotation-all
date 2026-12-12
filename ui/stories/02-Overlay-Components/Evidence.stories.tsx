import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { EvidenceEditor } from "../../library/evidence-editor.jsx";
import { manualPlay } from "../fixtures/manual-play";

const savedEvidence = [{ localId: "1", kind: "image", data: { name: "订单.png", mimeType: "image/png",
  content: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=" } }];

function EvidenceHarness({ saved = false, readOnly = false }: { saved?: boolean; readOnly?: boolean }) {
  const [resource, setResource] = useState({ kind: "annotation" });
  return <div style={{ background: "var(--ba-surface)", padding: 20 }}>
    <EvidenceEditor editor={{ resource, savedEvidence: saved ? savedEvidence : [] }} onUpdate={setResource} readOnly={readOnly}>
      <textarea style={{ background: "var(--ba-surface-input)", color: "var(--ba-ink)" }} aria-label="批注正文" readOnly={readOnly} defaultValue="核对订单金额"/>
    </EvidenceEditor>
  </div>;
}
const meta = { component: EvidenceHarness, args: { saved: false, readOnly: false } } satisfies Meta<typeof EvidenceHarness>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Empty: Story = {};
export const Existing: Story = { args: { saved: true }, play: manualPlay(async ({ canvas, userEvent }) => {
  await userEvent.upload(canvas.getByLabelText("选择图片或文件"), [new File(["a"], "订单.txt"), new File(["b"], "日志.txt")]);
  await userEvent.click(await canvas.findByRole("button", { name: "上移 订单.txt" }));
  await expect(canvas.getAllByRole("listitem")[0]).toHaveTextContent("订单.txt");
  await userEvent.click(canvas.getByRole("button", { name: "移除 日志.txt" }));
  await expect(canvas.getAllByRole("listitem")).toHaveLength(2);
}) };
export const InvalidBatch: Story = { play: async ({ canvas, userEvent }) => {
  await userEvent.upload(canvas.getByLabelText("选择图片或文件"), new File([], "空.txt"));
  await expect(await canvas.findByRole("alert")).toHaveTextContent("空文件");
} };
export const ReadOnly: Story = { args: { readOnly: true, saved: true }, play: async ({ canvas }) => {
  await expect(canvas.getByRole("button", { name: "移除 订单.png" })).toBeDisabled();
} };
