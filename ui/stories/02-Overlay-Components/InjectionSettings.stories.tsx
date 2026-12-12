import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { SiteSettings } from "../../library/site-settings.jsx";
import { manualPlay } from "../fixtures/manual-play";

function Settings({ initial = [], loading = false }: { initial?: string[], loading?: boolean }) {
  const service = {
    subscribe() {},
    async request(action: string, origin: string) {
      if (loading) return new Promise(() => {});
      if (action === "add") return [...initial, origin];
      return initial.filter(site => site !== origin);
    },
  };
  return <SiteSettings service={service}/>;
}
const meta = { component: Settings } satisfies Meta<typeof Settings>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Disabled: Story = { play: manualPlay(async ({canvas,userEvent}) => {
  await canvas.findByText("尚未添加网站");
  await userEvent.type(canvas.getByLabelText("网站"), "http://localhost:6012");
  await userEvent.click(canvas.getByRole("button", {name:"添加网站"}));
  await expect(await canvas.findByRole("listitem")).toHaveTextContent("localhost:6012");
}) };
export const Configured: Story = { args: { initial: ["http://127.0.0.1:6012", "https://example.com"] }, play: manualPlay(async ({canvas,userEvent}) => {
  await userEvent.click(await canvas.findByRole("button", {name:"移除 https://example.com"}));
  await expect(canvas.getAllByRole("listitem")).toHaveLength(1);
}) };
export const InvalidAddress: Story = { play:async ({canvas,userEvent}) => {
  await canvas.findByText("尚未添加网站");
  await userEvent.type(canvas.getByLabelText("网站"), "https://example.com/path");
  await userEvent.click(canvas.getByRole("button", {name:"添加网站"}));
  await expect(await canvas.findByRole("alert")).toHaveTextContent("网站根地址");
} };
export const Loading: Story = { args:{loading:true} };
