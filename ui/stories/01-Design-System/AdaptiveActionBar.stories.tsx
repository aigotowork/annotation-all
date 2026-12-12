import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { AdaptiveActionBar, FloatingCard, IconPlus, IconCopyAlt, type ActionDescriptor } from "../../design-system";
import "../fixtures/stories.css";

const onSelect = fn();
const actions: ActionDescriptor[] = [
  { id: "save", label: "保存", priority: "primary", tone: "primary", onSelect },
  { id: "reference", label: "添加引用", priority: "inline", icon: <IconPlus />, onSelect },
  { id: "target", label: "添加批注目标", priority: "inline", icon: <IconCopyAlt />, onSelect },
  { id: "export", label: "导出", priority: "overflow", onSelect },
  { id: "annotate", label: "为此素材添加批注", priority: "overflow", onSelect },
  { id: "draft", label: "下载草稿", priority: "overflow", onSelect },
  { id: "discard", label: "放弃草稿", priority: "danger", tone: "danger", onSelect },
  { id: "delete", label: "删除", priority: "danger", tone: "danger", onSelect },
];
const meta = {
  component: AdaptiveActionBar,
  args: { actions, maxInline: 2 },
  decorators: [(Story, context) => <main className="primitive-sheet"><FloatingCard className="primitive-action-demo" data-width={context.parameters.demoWidth}><Story /></FloatingCard></main>],
} satisfies Meta<typeof AdaptiveActionBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "保存" }));
    await expect(onSelect).toHaveBeenCalledTimes(1);
  },
};
export const Compact280: Story = {
  name: "Compact · 280px popup footer",
  parameters: { demoWidth: "popup" },
  args: { density: "compact", leadingDanger: true, maxInline: 1, actions: [actions[0], actions[1], actions[7]] },
};
export const Compact390: Story = {
  name: "Compact · 390px resource actions",
  parameters: { demoWidth: "compact" },
  args: { density: "compact" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "更多操作" }));
    await expect(canvas.getByRole("menuitem", { name: "删除" })).toBeVisible();
    await expect(canvas.getByRole("separator")).toBeVisible();
    await userEvent.click(canvas.getByRole("menuitem", { name: "导出" }));
    await expect(onSelect).toHaveBeenCalledTimes(1);
    await expect(canvas.queryByRole("menu")).not.toBeInTheDocument();
  },
};
export const Disabled: Story = {
  args: { actions: actions.map(action => ({ ...action, disabled: true })) },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("button", { name: "保存" })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: "更多操作" }));
    await expect(canvas.getByRole("menuitem", { name: "导出" })).toBeDisabled();
    await expect(onSelect).not.toHaveBeenCalled();
  },
};
export const Loading: Story = {
  args: { actions: actions.map(action => ({ ...action, loading: true })) },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "保存" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "保存" })).toHaveAttribute("aria-busy", "true");
  },
};
