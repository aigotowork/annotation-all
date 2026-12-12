import { useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { IconButton, IconCopyAnimated } from "../../design-system/index.ts";
import { addressKey, Catalog, createCatalogCache } from "../../catalog.jsx";
import { ResourceEditor } from "../../library/editor.jsx";
import { WorkspaceLayout } from "../../library/layouts/workspace.jsx";
import catalogCss from "../../catalog.css?inline";
import workspaceCss from "../../library/workspace.css?inline";
import "./resource-fixtures.css";

const rows = [
  { address: { rootId: "122", localPath: [] }, title: "订单页面反馈 · 待发货状态间距", kind: "annotation", hasChildren: true },
  { address: { rootId: "123", localPath: [] }, title: "OrderRow · src/orders/OrderRow.tsx:24", kind: "react-component", hasChildren: false },
];

const sampleMarkdownByKey: Record<string, string> = {
  "122": `## [122] 订单状态间距\n[Resource API](http://127.0.0.1:4400/api/v1/library/resources/122)\n\n**Feedback:** 请增加订单状态与订单信息之间的间距。`,
  "164": `## Page Feedback\n[Resource API](http://127.0.0.1:4400/api/v1/library/resources/164)\n\n### Page Feedback: http://127.0.0.1:4397/\n**Page:** React 标注练习 · 订单管理\n**Viewport:** 1440×900\n\n#### [164.2] span "待发货"\n[164.2.1]\n**Location:** table > tbody > tr:nth-child(2) > td:nth-child(3) > span\n**Position:** 520px, 214px (64×24px)\n**Feedback:** 为什么点击一下会出现 2 个资源？`,
  "164.2": `### [164.2] span "待发货"\n[Resource API](http://127.0.0.1:4400/api/v1/library/resources/164.2)\n\n[164.2.1]\n**Location:** table > tbody > tr:nth-child(2) > td:nth-child(3) > span\n**Feedback:** 为什么点击一下会出现 2 个资源？`,
  "164.2.1": `## span "待发货"\n[Resource API](http://127.0.0.1:4400/api/v1/library/resources/164.2.1)\n**Location:** table > tbody > tr:nth-child(2) > td:nth-child(3) > span\n**Position:** 520px, 214px (64×24px)`,
};

type FixtureResource = { kind: string; data: Record<string, unknown>; relations: unknown[] };
type FixtureEditor = {
  missing?: { rootId: string; localPath: string[] };
  address?: { rootId: string; localPath: string[] };
  owner?: { rootId: string; localPath: string[] };
  resource?: FixtureResource;
  previousDraft?: FixtureResource;
  hasDraft: boolean;
  stale?: boolean;
  targets?: Record<string, unknown>;
  observation?: { export(): Promise<unknown> };
  snapshot?: {
    title?: string;
    parent?: { rootId: string; localPath: string[] } | null;
    children?: { address: { rootId: string; localPath: string[] }; title: string; kind: string; hasChildren: boolean }[];
    resource: FixtureResource;
    annotations: unknown[];
    replies: { id: string; requestId: string; body: string; createdAt: string }[];
  };
};

export function CatalogHarness({ state = "ready" }: { state?: "ready" | "empty" | "pending" | "error" }) {
  const [cache] = useState(createCatalogCache);
  const [selection, setSelection] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [connection] = useState(() => {
    let failed = false;
    return {
      kinds: async () => ({ annotation: "批注", "react-component": "React 组件" }),
      library: {
        search: async ({ text, kind }: { text: string; kind?: string }) => {
          if (state === "pending") return new Promise(() => {});
          if (state === "error" && !failed) { failed = true; throw new Error("素材服务暂时离线"); }
          if (state === "empty") return [];
          return rows.filter(row => (!kind || row.kind === kind) && `${row.title} ${row.address.rootId}`.includes(text));
        },
        resource: () => ({ browse: async () => ({ children: [{ address: { rootId: "122", localPath: ["1"] }, title: "订单状态批注", kind: "annotation", hasChildren: false }] }) }),
      },
    };
  });
  return (
    <QueryClientProvider client={cache}>
      <main className="resource-fixture">
        <style>{`@scope (.resource-fixture) { ${catalogCss}\n${workspaceCss} }`}</style>
        <Catalog
          connection={connection}
          accepts={undefined}
          selected={undefined}
          onSelect={(row: { title: string }) => setSelection(row.title)}
          renderRowActions={(row: { address: { rootId: string; localPath: string[] } }) => {
            const key = addressKey(row.address);
            const copied = copiedKey === key;
            return (
              <IconButton
                label={`复制 #${key} 的 Markdown 反馈`}
                tooltip={copied ? "已复制" : "复制 Markdown 反馈"}
                icon={<IconCopyAnimated copied={copied} size={14} />}
                tone="secondary"
                size="sm"
                shape="circle"
                requireTrusted
                onClick={() => {
                  setCopiedKey(key);
                  setSelection(`已复制 #${key} Markdown · fixture only`);
                }}
              />
            );
          }}
        />
        <output data-story-harness="true" aria-live="polite">{selection}</output>
      </main>
    </QueryClientProvider>
  );
}

type EditorFixtureState =
  | "ready"
  | "missing"
  | "conflict"
  | "reply"
  | "busy"
  | "long"
  | "page-feedback"
  | "dom-element";

function createEditorFixture(state: EditorFixtureState): FixtureEditor {
  if (state === "missing") {
    return { missing: { rootId: "122", localPath: ["9"] }, hasDraft: false };
  }
  if (state === "page-feedback") {
    const resource: FixtureResource = {
      kind: "page-feedback",
      data: {
        title: "React 标注练习 · 订单管理",
        url: "http://127.0.0.1:4397/",
        viewport: { width: 1440, height: 900 },
        strokes: [{ points: [[10, 10], [80, 40]] }],
      },
      relations: [
        { kind: "owns", localId: "2" },
        { kind: "owns", localId: "3" },
      ],
    };
    return {
      address: { rootId: "164", localPath: [] },
      resource,
      hasDraft: false,
      targets: {},
      observation: {
        export: async () => ({ version: 1, resources: [{ address: { rootId: "164", localPath: [] }, resource }] }),
      },
      snapshot: {
        title: "React 标注练习 · 订单管理",
        parent: null,
        resource,
        children: [
          {
            address: { rootId: "164", localPath: ["2"] },
            title: "[164.2.1] 为什么点击一下会出现 2 个资源？ [164.2.2] 按理不应该啊?",
            kind: "annotation",
            hasChildren: true,
          },
          {
            address: { rootId: "164", localPath: ["3"] },
            title: "[164.3.1] 元素的 computed CSS 信息默认值过多，应精简展示",
            kind: "annotation",
            hasChildren: true,
          },
        ],
        annotations: [],
        replies: [],
      },
    };
  }
  if (state === "dom-element") {
    const resource: FixtureResource = {
      kind: "dom-element",
      data: {
        url: "http://127.0.0.1:4397/",
        locators: [
          { strategy: "css", value: "table.orders > tbody > tr:nth-child(2) > td:nth-child(3) > span.status-pill" },
          { strategy: "id", value: "order-status-1042" },
        ],
        observed: {
          tag: "span",
          textExcerpt: "待发货",
          accessibleName: "订单状态：待发货",
          rect: { x: 520, y: 214, width: 64, height: 24 },
        },
        component: {
          name: "OrderStatus",
          componentPath: ["OrdersPage", "OrderTable", "OrderRow", "OrderStatus"],
          source: "examples/react/orders.jsx:88:12",
        },
        details: {
          classes: ["status-pill", "status-pending"],
          attributes: { "data-status": "pending" },
          computedStyle: { display: "inline-flex", padding: "2px 8px" },
          properties: { scrollWidth: 64, scrollHeight: 24 },
        },
        diagnostic: {
          version: 1,
          nodes: [{ name: "OrderStatus", props: { status: "pending" } }],
        },
      },
      relations: [],
    };
    return {
      address: { rootId: "164", localPath: ["2", "1"] },
      resource,
      hasDraft: false,
      targets: {},
      observation: {
        export: async () => ({ version: 1, resources: [{ address: { rootId: "164", localPath: ["2", "1"] }, resource }] }),
      },
      snapshot: {
        title: "待发货",
        parent: { rootId: "164", localPath: ["2"] },
        resource,
        annotations: [],
        replies: [],
      },
    };
  }

  const resource: FixtureResource = {
    kind: "annotation",
    data: {
      title: "订单状态间距",
      body:
        state === "long"
          ? "请保留完整资源地址和上下文。".repeat(80)
          : "请增加订单状态与订单信息之间的间距。",
    },
    relations: [],
  };
  return {
    address: { rootId: "122", localPath: [] },
    resource,
    stale: state === "conflict",
    hasDraft: state === "conflict",
    targets: {},
    observation: {
      export: async () => ({ version: 1, resources: [{ address: { rootId: "122", localPath: [] }, resource }] }),
    },
    snapshot: {
      title: "订单状态间距",
      parent: null,
      resource: { ...resource, data: { ...resource.data, body: "其他窗口已更新此素材。" } },
      annotations: [],
      replies:
        state === "reply"
          ? [{ id: "reply-1", requestId: "request-1", body: "已调整间距，等待你复核。", createdAt: "2026-12-07T08:00:00Z" }]
          : [],
    },
  };
}

export function EditorHarness({ state = "ready" }: { state?: EditorFixtureState }) {
  const [editor, setEditor] = useState<FixtureEditor>(() => createEditorFixture(state));
  const [notice, setNotice] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const actions = {
    update: (next: FixtureResource) => setEditor(current => ({ ...current, resource: next, hasDraft: true })),
    save: () => setNotice("素材已保存 · fixture only"),
    discard: () => setNotice("草稿已放弃"),
    continueLatest: () => {
      setEditor(current =>
        current.snapshot
          ? { ...current, stale: false, previousDraft: current.resource, resource: current.snapshot.resource }
          : current,
      );
      setNotice("已在最新版本上继续，原草稿保留");
    },
    open: () => setNotice("打开素材 · fixture only"),
    pickMove: () => setNotice("选择移动目标 · fixture only"),
    promote: () => setNotice("发布为独立素材 · fixture only"),
    remove: () => setNotice("已删除 · fixture only"),
    formatMarkdown: async (addr: { rootId: string; localPath: string[] }) => {
      const key = addressKey(addr);
      return sampleMarkdownByKey[key] ?? `## [${key}] Fixture Markdown\n\n**Feedback:** 示例反馈内容`;
    },
    copyFeedback: (addr: { rootId: string; localPath: string[] }) => {
      const key = addressKey(addr);
      setCopiedKey(key);
      setNotice(`已复制 #${key} 的 Markdown 反馈 · fixture only`);
    },
    copyMarkdownText: (_md: string, addr: { rootId: string; localPath: string[] }) => {
      const key = addressKey(addr);
      setCopiedKey(key);
      setNotice(`已复制 #${key} 的 Markdown 反馈 · fixture only`);
    },
    copyText: (_text: string, label = "内容") => {
      setNotice(`已复制${label} · fixture only`);
      return true;
    },
    run: (operation: () => unknown) => operation(),
  };

  return (
    <main className="resource-fixture">
      <style>{`@scope (.resource-fixture) { ${catalogCss}\n${workspaceCss} }`}</style>
      <ResourceEditor
        editor={editor}
        busy={state === "busy"}
        connection={undefined}
        onError={(error: Error) => setNotice(error.message)}
        actions={actions}
        picker={null}
        setPicker={() => setNotice("关系选择器在目录故事中独立展示")}
        copiedKey={copiedKey}
      />
      <output data-story-harness="true" role="status">{notice}</output>
    </main>
  );
}

export function WorkspaceHarness({ initialTheme = "dark" }: { initialTheme?: "dark" | "light" }) {
  const [cache] = useState(createCatalogCache);
  const [theme, setTheme] = useState<"dark" | "light">(initialTheme);
  const [status, setStatus] = useState("已存到插件 · 1 项待同步");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedState, setSelectedState] = useState<"page-feedback" | "dom-element" | "ready">("page-feedback");
  const [editor, setEditor] = useState<FixtureEditor>(() => createEditorFixture("page-feedback"));

  const workspaceRows = [
    { address: { rootId: "165", localPath: [] }, title: "React 标注练习 · 订单管理", url: "http://127.0.0.1:4397/", kind: "page-feedback", hasChildren: true },
    { address: { rootId: "164", localPath: [] }, title: "React 标注练习 · 订单管理", url: "http://127.0.0.1:4397/", kind: "page-feedback", hasChildren: true },
    { address: { rootId: "122", localPath: [] }, title: "订单状态间距", kind: "annotation", hasChildren: false },
  ];

  const [connection] = useState(() => ({
    kinds: async () => ({ "page-feedback": "页面反馈", annotation: "批注", "dom-element": "网页元素" }),
    library: {
      search: async ({ text, kind }: { text: string; kind?: string }) =>
        workspaceRows.filter(row => (!kind || row.kind === kind) && `${row.title} ${row.address.rootId}`.includes(text)),
      resource: () => ({
        browse: async () => ({
          children: [
            { address: { rootId: "164", localPath: ["2"] }, title: "[164.2.1] 为什么点击一下会出现 2 个资源？", kind: "annotation", hasChildren: true },
            { address: { rootId: "164", localPath: ["2", "1"] }, title: "待发货 · OrderStatus", kind: "dom-element", hasChildren: false },
          ],
        }),
      }),
    },
  }));

  const selectFixture = (next: "page-feedback" | "dom-element" | "ready") => {
    setSelectedState(next);
    setEditor(createEditorFixture(next));
  };

  const actions = {
    update: (next: FixtureResource) => setEditor(current => ({ ...current, resource: next, hasDraft: true })),
    save: () => setStatus("已保存 · fixture only"),
    discard: () => setStatus("草稿已放弃"),
    continueLatest: () => setStatus("继续编辑 · fixture only"),
    open: ({ address }: { address?: { rootId: string; localPath: string[] } }) => {
      if (!address) return selectFixture("ready");
      const key = addressKey(address);
      if (key === "164" || key === "165") return selectFixture("page-feedback");
      if (key === "164.2.1") return selectFixture("dom-element");
      return selectFixture("ready");
    },
    pickMove: () => setStatus("选择移动目标 · fixture only"),
    promote: () => setStatus("发布为独立素材 · fixture only"),
    remove: () => setStatus("已删除 · fixture only"),
    formatMarkdown: async (addr: { rootId: string; localPath: string[] }) => {
      const key = addressKey(addr);
      return sampleMarkdownByKey[key] ?? sampleMarkdownByKey["164"];
    },
    copyFeedback: (addr: { rootId: string; localPath: string[] }) => {
      const key = addressKey(addr);
      setCopiedKey(key);
      setStatus(`已复制 #${key} 的 Markdown 反馈`);
    },
    copyMarkdownText: (_md: string, addr: { rootId: string; localPath: string[] }) => {
      const key = addressKey(addr);
      setCopiedKey(key);
      setStatus(`已复制 #${key} 的 Markdown 反馈`);
    },
    copyText: (_text: string, label = "内容") => {
      setStatus(`已复制${label}`);
      return true;
    },
    run: (operation: () => unknown) => operation(),
  };

  return (
    <QueryClientProvider client={cache}>
      <div className="workspace-fixture-root" data-theme={theme} style={{ background: "var(--ba-canvas)", minHeight: "100vh" }}>
        <style>{`@scope (.workspace-fixture-root) { ${catalogCss}\n${workspaceCss} }`}</style>
        <WorkspaceLayout
          modeLabel="扩展素材库"
          theme={theme}
          onToggleTheme={() => setTheme(current => (current === "dark" ? "light" : "dark") )}
          status={status}
          statusTone={status.startsWith("已复制") ? "success" : "warning"}
          syncControls={<button type="button" className="catalog-button sync-action-warning" onClick={() => setStatus("已检查同步队列")}>立即同步</button>}
          toolbar={
            <>
              <button type="button" className="catalog-button catalog-primary" onClick={() => selectFixture("ready")}>新建批注</button>
              <button type="button" className="catalog-button" onClick={() => setStatus("登记 React 组件 · fixture")}>登记 React 组件</button>
              <button type="button" className="catalog-button" onClick={() => setStatus("导入文件或图片 · fixture")}>导入文件或图片</button>
              <button type="button" className="catalog-button" onClick={() => setStatus("下载最近保存的反馈 · fixture")}>下载最近保存的反馈</button>
            </>
          }
          catalog={
            <Catalog
              connection={connection}
              accepts={undefined}
              selected={selectedState === "page-feedback" ? "164" : selectedState === "dom-element" ? "164.2.1" : "122"}
              onSelect={(row: { address: { rootId: string; localPath: string[] } }) => actions.open({ address: row.address })}
              renderRowActions={(row: { address: { rootId: string; localPath: string[] } }) => {
                const key = addressKey(row.address);
                const copied = copiedKey === key;
                return (
                  <IconButton
                    label={`复制 #${key} 的 Markdown 反馈`}
                    tooltip={copied ? "已复制" : "复制 Markdown 反馈"}
                    icon={<IconCopyAnimated copied={copied} size={14} />}
                    tone="secondary"
                    size="sm"
                    shape="circle"
                    requireTrusted
                    onClick={() => actions.copyFeedback(row.address)}
                  />
                );
              }}
            />
          }
        >
          <ResourceEditor
            editor={editor}
            busy={false}
            connection={connection}
            actions={actions}
            picker={null}
            setPicker={() => {}}
            onError={setStatus}
            copiedKey={copiedKey}
          />
        </WorkspaceLayout>
      </div>
    </QueryClientProvider>
  );
}
