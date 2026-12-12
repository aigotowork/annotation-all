import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { CatalogHarness, EditorHarness, WorkspaceHarness } from "../fixtures/ResourceHarness";
import { manualPlay } from "../fixtures/manual-play";

const meta = {
  component: CatalogHarness,
  subcomponents: { EditorHarness, WorkspaceHarness },
  tags: ["ai-generated"],
  args: { state: "ready" },
  argTypes: { state: { control: "select", options: ["ready", "empty", "pending", "error"], description: "Initial catalog SDK supply; remount after changing to recreate its per-mount connection/cache. Editor stories use their own named snapshots." } },
  parameters: { docs: { description: { component: `Browse published-resource addresses and edit a resource with its surrounding version/reply context. The actual Catalog and ResourceEditor receive deterministic SDK/action ports; each catalog mount owns a QueryClient.

**Prerequisite:** open Preview and use real pointer/keyboard input for production Action controls. Their isTrusted guard rejects synthetic clicks; the catalog search play case exercises the input only. **Expected:** catalog selection and editor callbacks appear in local output. **Boundary:** no HTTP, extension storage or collaboration writes occur. Pending never resolves; error fails once before manual retry. Save/move/delete notices acknowledge intents. Editor snapshots and replies are supplied data, not a running server. Reopen/remount to reset.` } } },
} satisfies Meta<typeof CatalogHarness>;
export default meta;
type Story = StoryObj<typeof meta>;
export const EmptyInbox: Story = {
  parameters: { layout: "fullscreen" },
  render: () => <WorkspaceHarness initialTheme="light" empty />,
  play: async ({canvas, userEvent}) => {
    await expect(await canvas.findByText("暂无素材")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", {name:"新建批注"}));
    await expect(await canvas.findByRole("toolbar", {name:"素材操作"})).toBeVisible();
  },
};
export const CatalogReady: Story = {
  parameters: { docs: { description: { story: "Search for no-match: the empty search result appears. Clear search: both root rows return. With trusted input, filter by kind, enter the root with children and select a child; selection appears below the catalog. Hovering or focusing a row reveals its quick-copy Markdown icon button. The play function checks search/no-results/recovery when explicitly run." } } },
  play: manualPlay(async ({ canvas, userEvent }) => {
    await expect(await canvas.findByText("OrderRow · src/orders/OrderRow.tsx:24")).toBeVisible();
    await userEvent.type(canvas.getByRole("searchbox"), "no-match");
    await expect(await canvas.findByText("无匹配素材")).toBeVisible();
    await userEvent.clear(canvas.getByRole("searchbox"));
    await expect(await canvas.findByText("OrderRow · src/orders/OrderRow.tsx:24")).toBeVisible();
  }),
};
export const Empty: Story = { args: { state: "empty" }, parameters: { docs: { description: { story: "The SDK supplies no rows, so clearing search still leaves no matches. Inspect the shared no-results message and search controls. No create/import backend is attached." } } } };
export const Pending: Story = { args: { state: "pending" }, parameters: { docs: { description: { story: "Inspect the loading presentation while the SDK promise stays unresolved. Waiting does not transition to Ready; open Catalog Ready for the loaded state." } } } };
export const ErrorRecovery: Story = { args: { state: "error" }, parameters: { docs: { description: { story: "Start with 素材服务暂时离线. Click retry using real browser input: the next fixture request returns the root rows. Remount recreates the one-time failure. This is local recovery, not a network reconnect." } } } };
export const Editor = { parameters: { controls: { disable: true }, docs: { description: { story: "Edit the title/body of the supplied annotation; local draft state changes. Save produces 素材已保存 · fixture only. Inline Copy Markdown and overflow Markdown Preview use local fixture ports." } } }, render: () => <EditorHarness />, play: manualPlay(async ({ canvas, userEvent }) => {
  await userEvent.type(canvas.getByLabelText("批注正文"), " 保持状态标签对齐。");
  await userEvent.click(canvas.getByRole("button", { name: "更多操作" }));
  for (const name of ["导出", "为此素材添加批注", "下载草稿", "放弃草稿", "删除"]) {
    await expect(canvas.getByRole("menuitem", { name })).toBeEnabled();
  }
}) };
export const PageFeedbackOverview = {
  parameters: { controls: { disable: true }, docs: { description: { story: "Inspect a saved page-feedback root (#164) with primary Copy Feedback (Markdown), inline Markdown preview toggle, page metadata chips, and child annotation rows with per-item quick-copy icon buttons." } } },
  render: () => <EditorHarness state="page-feedback" />,
};
export const DomElementInspector = {
  parameters: { controls: { disable: true }, docs: { description: { story: "Inspect a captured DOM element (#164.2.1) with structured summary cards, breadcrumb navigation back to parent #164.2, copyable CSS selector and React source location, and collapsible technical snapshots." } } },
  render: () => <EditorHarness state="dom-element" />,
};
export const WorkspaceDark = {
  parameters: { layout: "fullscreen", controls: { disable: true }, docs: { description: { story: "Full management console workspace in dark theme with explicit canvas surface, grouped header actions, sync status bar, quick-copy catalog rows, and page-feedback detail panel." } } },
  render: () => <WorkspaceHarness initialTheme="dark" />,
};
export const WorkspaceLight = {
  parameters: { layout: "fullscreen", controls: { disable: true }, docs: { description: { story: "Full management console workspace in light theme verifying full-viewport canvas contrast and surface hierarchy." } } },
  render: () => <WorkspaceHarness initialTheme="light" />,
};
export const MissingResource = { parameters: { controls: { disable: true }, docs: { description: { story: "Inspect the missing address 122.9 and its recovery presentation. This snapshot has no resolved resource to edit. It does not fetch or recreate the missing target." } } }, render: () => <EditorHarness state="missing" /> };
export const ConflictRecovery = { parameters: { controls: { disable: true }, docs: { description: { story: "Start with a stale resource and a local draft. Continue on the latest version using real browser input: the newer body appears, the stale warning clears and the previous draft is retained by the local editor state. No concurrent-window detection runs here." } } }, render: () => <EditorHarness state="conflict" />, play: manualPlay(async ({ canvas, userEvent }) => {
  await expect(canvas.getByRole("button", { name: "继续编辑" })).toBeEnabled();
  await expect(canvas.getAllByLabelText("批注正文")[0]).toHaveAttribute("readonly");
  await userEvent.click(canvas.getByRole("button", { name: "更多操作" }));
  await expect(canvas.getByRole("menuitem", { name: "下载草稿" })).toBeEnabled();
  await expect(canvas.getByRole("menuitem", { name: "放弃草稿" })).toBeEnabled();
}) };
export const AgentReply = { parameters: { controls: { disable: true }, docs: { description: { story: "Inspect the supplied reply 已调整间距，等待你复核。 alongside the annotation. This is an immutable reply snapshot; no send, SSE stream or agent completion is simulated." } } }, render: () => <EditorHarness state="reply" /> };
export const Busy = { parameters: { controls: { disable: true }, docs: { description: { story: "Compare action availability while the real editor receives busy=true. Busy is a fixed snapshot and does not finish on a timer; open Editor for the available state." } } }, render: () => <EditorHarness state="busy" /> };
export const LongContent = { parameters: { controls: { disable: true }, docs: { description: { story: "Inspect and edit the long repeated body at desktop and narrow widths. Check scrolling and action reachability without losing the resource address. This is content stress data, not a performance benchmark." } } }, render: () => <EditorHarness state="long" /> };
