import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";
import { IconButton, MonogramBadge, IconPlus, IconTrash } from "../../design-system";
import "../fixtures/stories.css";

const meta = {
  component: IconButton,
  subcomponents: { MonogramBadge },
  args: { label: "添加批注", icon: <IconPlus />, onClick: fn() },
  decorators: [Story => <main className="primitive-sheet"><div className="primitive-row"><Story /></div></main>],
} satisfies Meta<typeof IconButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "添加批注" }));
    await expect(args.onClick).toHaveBeenCalledTimes(1);
  },
};
export const Primary: Story = { args: { tone: "primary" } };
export const Secondary: Story = { args: { tone: "secondary" } };
export const Danger: Story = { args: { label: "删除批注", icon: <IconTrash />, tone: "danger" } };
export const SmallCircle: Story = { args: { size: "sm", shape: "circle" } };
export const MediumRounded: Story = { args: { size: "md", shape: "rounded" } };
export const Active: Story = {
  args: { active: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "添加批注" })).toHaveAttribute("aria-pressed", "true");
  },
};
export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByRole("button", { name: "添加批注" })).toBeDisabled();
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};
export const Loading: Story = {
  args: { loading: true },
  play: async ({ canvas }) => {
    const button = canvas.getByRole("button", { name: "添加批注" });
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute("aria-busy", "true");
  },
};
export const SingleGlyph: Story = { args: { label: "React 快照", icon: undefined, monogram: "R", tone: "primary" } };
export const BadgeGallery: Story = {
  render: () => <div className="primitive-stack"><h2>来源与状态</h2><div className="primitive-row">
    <MonogramBadge glyph="React" tone="primary" size="sm" shape="circle" />
    <MonogramBadge glyph="批注" tone="secondary" size="md" shape="rounded" />
    <MonogramBadge glyph="!" tone="danger" size="md" />
    <MonogramBadge glyph="✓" tone="success" size="sm" />
    <span>React · 批注 · 异常 · 完成</span>
  </div></div>,
};
