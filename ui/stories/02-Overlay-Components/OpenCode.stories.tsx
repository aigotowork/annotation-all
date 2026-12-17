import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor } from "storybook/test";
import { OpenCodeForm } from "../../library/opencode.jsx";
import { manualPlay } from "../fixtures/manual-play";
import workspace from "../../library/workspace.css?inline";
import catalog from "../../catalog.css?inline";
import "../fixtures/resource-fixtures.css";

const projects = [{ id: "orders", name: "订单管理" }, { id: "docs", name: "帮助中心" }];
const agents = [{ id: "build", name: "Build" }, { id: "plan", name: "Plan" }];
const result = { pairId: "preview", projects, agents, projectId: "orders" };
const delay = () => new Promise(resolve => setTimeout(resolve, 30));

function SettingsStory({ state, save }: {
  state: "disabled" | "enabled" | "error" | "loading" | "choose" | "empty";
  save: (value: Record<string, unknown>) => void;
}) {
  const enabled = state === "enabled";
  type Binding = { appId: string; projectId: string; displayName: string; projectName: string; workingDirectory: string; agentId: string; agentName: string };
  const bindings: Binding[] = enabled ? [{
    appId: "com.example.orders", projectId: "", displayName: "订单管理", projectName: "订单管理",
    workingDirectory: "/work/orders", agentId: "build", agentName: "Build",
  }] : [];
  const initial = enabled
    ? {
      enabled,
      paired: true,
      engines: [{ id: "default", name: "127.0.0.1:49374", url: "http://127.0.0.1:49374", paired: true }],
      annotationUrl: "http://192.168.10.4:4400",
    }
    : { enabled, engines: [] };
  async function connect(_input: { local?: boolean; link?: string }) {
    await delay();
    if (state === "error") throw new Error("配对链接无效或已过期，请重新生成链接。");
    if (state === "loading") return new Promise(() => {});
    if (state === "choose" || state === "empty") return { ...result, projectId: "", agents: [], projects: state === "empty" ? [] : projects };
    return result;
  }
  return <div className="resource-fixture">
    <style>{`@scope (.resource-fixture) {${catalog}\n${workspace}}`}</style>
    <div className="console-section">
      <OpenCodeForm
        key={state}
        initial={initial}
        bindings={bindings}
        discoveredApps={enabled ? [{ appId: "com.example.docs", projectId: "", displayName: "帮助中心", submissions: 2, lastSeen: "2026-12-16T00:00:00Z" }] : []}
        stats={enabled ? { total: 7, counts: { queued: 1, running: 2, review: 3, blocked: 1 } } : undefined}
        onSave={async (value: Record<string, unknown>) => { await delay(); save(value); }}
        onConnect={connect}
        onSaveBindings={async () => { await delay(); }}
        onDiscover={async () => { await delay(); return result; }}
        onAgents={async () => { await delay(); return agents; }}
      />
    </div>
  </div>;
}
const meta = { component: SettingsStory, args: { save: fn() } } satisfies Meta<typeof SettingsStory>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Disabled: Story = { args: { state: "disabled" }, play: manualPlay(async ({ canvas, args }) => {
  await expect(canvas.getByText("自动处理已关闭")).toBeVisible();
  await expect(args.save).not.toHaveBeenCalled();
}) };
export const Matched: Story = { args: { state: "disabled" }, play: manualPlay(async ({ canvas, userEvent, args }) => {
  await userEvent.click(canvas.getByRole("button", { name: "连接本机 OpenCode" }));
  await expect(await canvas.findByLabelText("appId")).toBeVisible();
  await userEvent.type(canvas.getByLabelText("appId"), "com.example.orders");
  await userEvent.type(canvas.getByLabelText("页面项目名称"), "订单管理");
  await userEvent.type(canvas.getByLabelText("OpenCode 工作目录"), "/work/orders");
  await userEvent.click(canvas.getByRole("button", { name: "验证并添加绑定" }));
  await expect(await canvas.findByText(/绑定验证成功/)).toBeVisible();
  await userEvent.type(canvas.getByLabelText("appId"), "com.example.docs");
  await userEvent.type(canvas.getByLabelText("页面项目名称"), "帮助中心");
  await userEvent.type(canvas.getByLabelText("OpenCode 工作目录"), "/work/orders/apps/docs");
  await userEvent.click(canvas.getByRole("button", { name: "验证并添加绑定" }));
  await expect(await canvas.findByText(/帮助中心 · com.example.docs/)).toBeVisible();
  await expect(canvas.getAllByRole("button", { name: "移除" })).toHaveLength(2);
  await userEvent.click(canvas.getAllByRole("button", { name: "编辑" })[1]);
  await waitFor(() => expect(canvas.getByRole("button", { name: "验证并更新绑定" })).toBeEnabled());
  await userEvent.click(canvas.getByRole("button", { name: "验证并更新绑定" }));
  await expect(await canvas.findByText(/绑定已更新/)).toBeVisible();
  await userEvent.click(canvas.getAllByRole("button", { name: "移除" })[1]);
  await waitFor(() => expect(canvas.queryByText(/帮助中心 · com.example.docs/)).not.toBeInTheDocument());
  await userEvent.click(canvas.getByRole("button", { name: "开启自动处理" }));
  await waitFor(() => expect(args.save).toHaveBeenCalled());
}) };
export const Enabled: Story = { args: { state: "enabled" }, play: manualPlay(async ({ canvas, args }) => {
  await expect(canvas.getByText(/待审查 3/)).toBeVisible();
  await expect(canvas.getByText(/发现的未绑定应用/)).toBeVisible();
  await expect(args.save).not.toHaveBeenCalled();
}) };
export const ChooseProject: Story = { args: { state: "choose" }, play: manualPlay(async ({ canvas, userEvent, args }) => {
  await userEvent.click(canvas.getByRole("button", { name: "连接本机 OpenCode" }));
  await expect(await canvas.findByRole("button", { name: "开启自动处理" })).toBeDisabled();
  await userEvent.selectOptions(canvas.getByLabelText("OpenCode 项目"), "docs");
  await waitFor(() => expect(canvas.getByLabelText("主控 Agent")).toHaveValue("build"));
  await expect(args.save).not.toHaveBeenCalled();
}) };
export const ConnectionError: Story = { args: { state: "error" }, play: manualPlay(async ({ canvas, userEvent, args }) => {
  await userEvent.click(canvas.getByText("使用配对链接"));
  await userEvent.type(canvas.getByLabelText("配对链接"), "https://example.test/auth/connect/expired");
  await userEvent.click(canvas.getByRole("button", { name: "配对" }));
  await expect(await canvas.findByText(/配对链接无效/)).toBeVisible();
  await expect(args.save).not.toHaveBeenCalled();
}) };
export const Connecting: Story = { args: { state: "loading" }, play: manualPlay(async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "连接本机 OpenCode" }));
  await expect(await canvas.findByText(/正在连接/)).toBeVisible();
}) };
export const Empty: Story = { args: { state: "empty" }, play: manualPlay(async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "连接本机 OpenCode" }));
  await expect(await canvas.findByText(/未找到项目/)).toBeVisible();
}) };
