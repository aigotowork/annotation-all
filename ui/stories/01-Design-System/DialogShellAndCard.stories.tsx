import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { DialogShell, FloatingCard, MonogramBadge, type DialogShellProps } from "../../design-system";
import "../fixtures/stories.css";

const onSave = fn();
function DialogDemo(args: DialogShellProps) {
  const [open, setOpen] = useState(true);
  return <main className="primitive-sheet"><DialogShell {...args} open={open} onClose={() => { args.onClose(); setOpen(false); }} />
    {!open && <button data-story-harness="true" onClick={() => setOpen(true)}>重新打开对话框</button>}
  </main>;
}
const meta = {
  component: DialogShell,
  subcomponents: { FloatingCard },
  args: {
    title: "保存页面反馈", subtitle: "运营中心 / 订单管理", badge: <MonogramBadge glyph="2" tone="primary" />,
    theme: "dark", width: "md", onClose: fn(),
    actions: [{ id: "save", label: "保存全部页面", priority: "primary", onSelect: onSave }],
    footerLeading: "2 个页面 · 3 条批注",
    children: <p>订单状态间距、运输状态对齐和截图标记已包含在本次反馈中。</p>,
  },
  render: args => <DialogDemo {...args} />,
} satisfies Meta<typeof DialogShell>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "保存全部页面" }));
    await expect(onSave).toHaveBeenCalledTimes(1);
    await userEvent.click(canvas.getByRole("button", { name: "关闭" }));
    await expect(args.onClose).toHaveBeenCalledTimes(1);
    await expect(canvas.queryByRole("dialog")).not.toBeInTheDocument();
  },
};
export const Small: Story = { args: { width: "sm" } };
export const Light: Story = { args: { theme: "light" } };
export const SmallLight: Story = { args: { theme: "light", width: "sm" } };
export const FloatingCards: Story = {
  render: () => <main className="primitive-sheet"><div className="primitive-row">
    <FloatingCard theme="dark" elevation="panel"><h2>OrderRow</h2><p>src/orders/OrderRow.tsx:24</p></FloatingCard>
    <FloatingCard theme="light" padding="compact" elevation="popup"><h2>订单状态</h2><p>待发货 · 更新于今天 10:24</p></FloatingCard>
  </div></main>,
};
