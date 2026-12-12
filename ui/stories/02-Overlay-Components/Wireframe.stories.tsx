/** @aiPurpose Cover each layout kind through the canonical scalable preview renderer. */
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Wireframe } from "../../overlay/layout/preview/wireframe";
import { COMPONENT_REGISTRY } from "../../overlay/layout/types";

const meta = { component: Wireframe, args: { type: "card", width: 280, height: 240 }, parameters: { layout: "centered" } } satisfies Meta<typeof Wireframe>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Card: Story = {};
export const Text: Story = { args: { type: "text", text: "发布清单与审核意见" } };
export const PageElement: Story = { args: { type: "element" } };
export const AllKinds: Story = {
  render: () => <div className="story-sheet"><h1>组件线框预览</h1><div className="story-grid">
    {COMPONENT_REGISTRY.flatMap(category => category.items).map(item => <div className="story-tile" key={item.type}>
      <Wireframe type={item.type} width={item.width} height={item.height} /><span>{item.label}</span>
    </div>)}
  </div></div>,
  play: async ({ canvasElement }) => {
    const total = COMPONENT_REGISTRY.reduce((count, category) => count + category.items.length, 0);
    await expect(canvasElement.querySelectorAll("[data-wireframe-kind]")).toHaveLength(total);
  },
};
