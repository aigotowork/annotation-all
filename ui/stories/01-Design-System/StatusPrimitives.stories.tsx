import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { EmptyState, InlineBanner, type InlineBannerProps } from "../../design-system";
import "../fixtures/stories.css";

const retry = fn();
function DismissibleBanner(args: InlineBannerProps) {
  const [visible, setVisible] = useState(true);
  return visible ? <InlineBanner {...args} onDismiss={() => { args.onDismiss?.(); setVisible(false); }} /> : null;
}
const meta = {
  component: EmptyState,
  subcomponents: { InlineBanner },
  args: { title: "暂无批注", detail: "此页面还没有保存的批注。" },
  decorators: [Story => <main className="primitive-sheet"><div className="primitive-stack"><Story /></div></main>],
} satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Loading: Story = {
  args: { title: "正在加载素材…", detail: "正在读取已保存的内容。", tone: "info", action: { id: "loading", label: "加载中…", priority: "primary", loading: true, onSelect: retry } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "加载中…" })).toBeDisabled();
    await expect(retry).not.toHaveBeenCalled();
  },
};
export const ErrorState: Story = {
  name: "Error",
  args: { title: "素材暂时无法加载", detail: "连接已中断，可以重试。", tone: "danger", action: { id: "retry", label: "重试", priority: "primary", tone: "primary", onSelect: retry } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "重试" }));
    await expect(retry).toHaveBeenCalledTimes(1);
  },
};
export const Info: Story = { render: () => <InlineBanner tone="info" title="草稿仅保存在当前浏览器" detail="保存后可在素材库继续编辑。" /> };
export const Warning: Story = { render: () => <InlineBanner tone="warning" title="服务器素材已更新" detail="本地草稿已保留，可继续编辑最新版本。" /> };
export const Danger: Story = {
  render: () => <InlineBanner tone="danger" title="保存失败" action={{ id: "retry", label: "重新保存", priority: "primary", onSelect: retry }} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "重新保存" }));
    await expect(retry).toHaveBeenCalledTimes(1);
  },
};
export const Success: Story = { render: () => <InlineBanner tone="success" title="素材已保存" detail="所有修改已同步。" /> };
const dismiss = fn();
export const Dismissible: Story = {
  render: () => <DismissibleBanner tone="success" title="素材已保存" onDismiss={dismiss} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "关闭提示" }));
    await expect(dismiss).toHaveBeenCalledTimes(1);
    await expect(canvas.queryByText("素材已保存")).not.toBeInTheDocument();
  },
};
