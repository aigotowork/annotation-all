import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DeliveryPanel } from "../../library/delivery.jsx";
import css from "../../library/delivery.css?inline";
import catalog from "../../catalog.css?inline";
import "../fixtures/resource-fixtures.css";

function DeliveryStory({state}: {state:"saved"|"draft"|"waiting"|"reply"|"offline"}) {
  const [cache] = useState(() => new QueryClient());
  const address = {rootId:"164",localPath:[]};
  const observation = {
    snapshot: {address,stamp:"revision-1"},
    delivery: async () => {
      if (state === "offline") throw new Error("无法连接素材服务器");
      return state === "waiting" || state === "reply" ? { id:"review164",createdAt:"2026-12-12T12:00:00Z",
        replies:state === "reply" ? [{requestId:"r1",body:"已修正订单间距"}] : [] } : null;
    },
    previewSubmission: async ({images}:{images:boolean}) => ({ feedback:[{}], markdown:"订单状态间距太小", attachments:images?[{name:"订单.png",size:12000}]:[] }),
    submit: async () => ({id:"demo164",createdAt:"2026-12-12T12:00:00Z",replies:[]}),
  };
  return <QueryClientProvider client={cache}><div className="resource-fixture">
    <style>{`@scope (.resource-fixture) {${catalog}\n${css}}`}</style>
    <DeliveryPanel editor={{address,observation,resource:{kind:"annotation"},hasDraft:state==="draft"}}/>
  </div></QueryClientProvider>;
}
const meta = {component:DeliveryStory} satisfies Meta<typeof DeliveryStory>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Saved:Story = {args:{state:"saved"},play:async({canvas})=>{
  await expect(await canvas.findByText("此版本未发送")).toBeVisible();
}};
export const Draft:Story = {args:{state:"draft"},play:async({canvas})=>{
  await expect(canvas.getByRole("button",{name:"发送给 Agent"})).toBeDisabled();
}};
export const Waiting:Story = {args:{state:"waiting"}};
export const Reply:Story = {args:{state:"reply"}};
export const Offline:Story = {args:{state:"offline"}};
