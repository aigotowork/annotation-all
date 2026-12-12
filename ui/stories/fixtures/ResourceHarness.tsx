import { useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ResourceMarkdown } from "../../../extension/application/resource-markdown.js";
import { CatalogQuery } from "../../../extension/domain/catalog-query.js";
import { Resource, ResourceTree } from "../../../extension/domain/resource.js";
import { ResourceAddress } from "../../../extension/domain/resource-address.js";
import { ResourceGraph } from "../../../extension/domain/resource-graph.js";
import { IconButton, IconCopyAnimated } from "../../design-system/index.ts";
import { addressKey, Catalog, createCatalogCache } from "../../catalog.jsx";
import { ResourceEditor } from "../../library/editor.jsx";
import { WorkspaceLayout, ReviewControl, useReviewQueue } from "../../library/layouts/workspace.jsx";
import catalogCss from "../../catalog.css?inline";
import workspaceCss from "../../library/workspace.css?inline";
import "./resource-fixtures.css";

const rows = [
  { address: { rootId: "122", localPath: [] }, title: "订单页面反馈 · 待发货状态间距", kind: "annotation", hasChildren: true },
  { address: { rootId: "123", localPath: [] }, title: "OrderRow · src/orders/OrderRow.tsx:24", kind: "react-component", hasChildren: false },
];

type Address = { rootId: string; localPath: string[] };

type FixtureResource = { kind: string; data: Record<string, unknown>; relations: unknown[] };
type SearchCriteria = { text?: string; kind?: string };

function searchRows<T extends { address: Address }>(entries: T[], criteria: SearchCriteria) {
  const query = new CatalogQuery(criteria);
  return entries.filter(header => query.matches({ rootId: header.address.rootId, header }));
}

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
    stamp?: string;
    address?: { rootId: string; localPath: string[] };
    title?: string;
    parent?: { rootId: string; localPath: string[] } | null;
    children?: { address: { rootId: string; localPath: string[] }; title: string; kind: string; hasChildren: boolean; replies?: {requestId:string;body:string}[] }[];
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
        search: async (criteria: SearchCriteria) => {
          if (state === "pending") return new Promise(() => {});
          if (state === "error" && !failed) { failed = true; throw new Error("素材服务暂时离线"); }
          if (state === "empty") return [];
          return searchRows(rows, criteria);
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
                  setSelection(`模拟复制 #${key} Markdown，未写入剪贴板`);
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

function createFixtures(state: EditorFixtureState) {
  const url = "http://127.0.0.1:4397/";
  const statusElement = {
      kind: "dom-element",
      data: {
        url,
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
  const page = { title: "React 标注练习 · 订单管理", url, viewport: { width: 1440, height: 900 },
    strokes: [{ points: [[10, 10], [80, 40]] }] };
  const comments = [
    { id: "2", text: "为什么点击一下会出现 2 个资源？ [164.2.2] 按理不应该啊?", elements: [statusElement, {
      kind: "dom-element", data: { url, locators: [{ strategy: "css", value: "tr#order-1042" }], observed: { tag: "tr", textExcerpt: "订单 1042" } },
    }] },
    { id: "3", text: "元素的 computed CSS 信息默认值过多，应精简展示", elements: [statusElement] },
  ];
  const body = "请增加订单状态与订单信息之间的间距。";
  const roots = new Map([
    ["164", new Resource({ kind: "page-feedback", data: { ...page, pages: [page] },
      relations: comments.map(({ id, text, elements }) => ({ kind: "owns", localId: id, resource: {
        kind: "annotation", data: { body: `[164.${id}.1] ${text}`, pageIndex: 0 },
        relations: elements.flatMap((resource, index) => {
          const localId = String(index + 1);
          return [{ kind: "owns", localId, resource }, { kind: "annotates", target: new ResourceAddress("164", [id, localId]) }];
        }),
      } })),
    })],
    ["122", new Resource({ kind: "annotation", data: { title: "订单状态间距",
      body: state === "long" ? "请保留完整资源地址和上下文。".repeat(80) : state === "conflict" ? "其他窗口已更新此素材。" : body,
    }, relations: [] })],
  ]);
  const graph = new ResourceGraph(Array.from(roots, ([rootId, resource], i) => ({
    rootId, header: resource.header(), stamp: `fixture-${rootId}`, updatedAt: Date.UTC(2026, 11, 12 - i),
  })));
  const view = (address: Address) => Resource.view(new ResourceTree(roots.get(address.rootId)).find(address));
  const replies = (address: Address) => {
    const key = addressKey(address);
    const text = key === "164.2" ? "已合并重复采集的目标，保留组件源码位置。"
      : key === "122" && state === "reply" ? "已调整间距，等待你复核。" : null;
    return text ? [{ id: "reply-1", requestId: "request-1", body: text, createdAt: "2026-12-07T08:00:00Z" }] : [];
  };
  function exportGraph(entry: ResourceAddress) {
    const { found, missing } = graph.closure(entry);
    return { entry: entry.snapshot(), missing, resources: found.map(address => ({ address: address.snapshot(), ...view(address) })) };
  }
  function open(address: Address): FixtureEditor {
    const entry = ResourceAddress.from(address);
    if (!graph.has(entry)) return { missing: address, hasDraft: false };
    const resource = view(address);
    const snapshot = graph.browse(entry);
    const stale = state === "conflict" && entry.key === "122";
    return {
      address, resource: stale ? { ...resource, data: { ...resource.data, body } } : resource,
      stale, hasDraft: stale, targets: graph.targets(entry), observation: { export: async () => exportGraph(entry) },
      snapshot: { ...snapshot, resource, stamp: graph.rootStamp(entry), annotations: graph.annotations(entry), replies: replies(address),
        children: snapshot.children.map((child: { address: Address; kind: string }) => child.kind === "annotation"
          ? { ...child, body: view(child.address).data.body, replies: replies(child.address) } : child),
      },
    };
  }
  const initial = state === "missing" ? "122.9" : state === "page-feedback" ? "164" : state === "dom-element" ? "164.2.1" : "122";
  return {
    initial: open(ResourceAddress.parse(initial).snapshot()), open,
    rows: Array.from(roots.keys(), rootId => {
      const address = new ResourceAddress(rootId);
      return { ...graph.describe(address), stamp: graph.rootStamp(address) };
    }),
    browse: (address: Address) => graph.browse(ResourceAddress.from(address)),
    formatMarkdown: async (address: Address) => {
      const entry = ResourceAddress.from(address);
      return new ResourceMarkdown(entry, exportGraph(entry).resources, "http://127.0.0.1:4400").render();
    },
  };
}

function useFixtureEditor(state: EditorFixtureState, notify: (message: string) => void) {
  const [fixtures] = useState(() => createFixtures(state));
  const [editor, setEditor] = useState(fixtures.initial);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  function copyMarkdownText(markdown: string, address: Address) {
    const key = addressKey(address);
    setCopiedKey(key);
    notify(`模拟复制 #${key} 的 Markdown 反馈（${markdown.length} 字符），未写入剪贴板`);
  }
  const copyActions = {
    formatMarkdown: fixtures.formatMarkdown, copyMarkdownText,
    copyFeedback: async (address: Address) => copyMarkdownText(await fixtures.formatMarkdown(address), address),
    copyText: (_text: string, label = "内容") => { notify(`模拟复制${label}，未写入剪贴板`); return true; },
  };
  return { fixtures, editor, setEditor, copiedKey, copyActions };
}

export function EditorHarness({ state = "ready" }: { state?: EditorFixtureState }) {
  const [notice, setNotice] = useState("");
  const { fixtures, editor, setEditor, copiedKey, copyActions } = useFixtureEditor(state, setNotice);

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
    open: ({ address }: { address?: Address }) => setEditor(fixtures.open(address ?? new ResourceAddress("122").snapshot())),
    pickMove: () => setNotice("选择移动目标 · fixture only"),
    promote: () => setNotice("发布为独立素材 · fixture only"),
    remove: () => setNotice("已删除 · fixture only"),
    ...copyActions,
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

export function WorkspaceHarness({ initialTheme = "dark", empty = false }: { initialTheme?: "dark" | "light"; empty?: boolean }) {
  const queue = useReviewQueue();
  const [reading, setReading] = useState(!empty);
  const [cache] = useState(createCatalogCache);
  const [theme, setTheme] = useState<"dark" | "light">(initialTheme);
  const [status, setStatus] = useState("");
  const { fixtures, editor, setEditor, copiedKey, copyActions } = useFixtureEditor("page-feedback", setStatus);
  const workspaceRows = empty ? [] : fixtures.rows;

  const [connection] = useState(() => ({
    kinds: async () => ({ "page-feedback": "页面反馈", annotation: "批注", "dom-element": "网页元素" }),
    library: {
      search: async (criteria: SearchCriteria) => searchRows(workspaceRows, criteria),
      resource: (address: Address) => ({ browse: async () => fixtures.browse(address) }),
    },
  }));

  const actions = {
    update: (next: FixtureResource) => setEditor(current => ({ ...current, resource: next, hasDraft: true })),
    save: () => setStatus("已保存 · fixture only"),
    discard: () => setStatus("草稿已放弃"),
    continueLatest: () => setStatus("继续编辑 · fixture only"),
    open: ({ address }: { address?: Address }) => {
      setReading(true);
      setEditor(fixtures.open(address ?? new ResourceAddress("122").snapshot()));
    },
    pickMove: () => setStatus("选择移动目标 · fixture only"),
    promote: () => setStatus("发布为独立素材 · fixture only"),
    remove: () => setStatus("已删除 · fixture only"),
    ...copyActions,
    run: (operation: () => unknown) => operation(),
  };

  return (
    <QueryClientProvider client={cache}>
      <div className="workspace-fixture-root" data-theme={theme} style={{ background: "var(--ba-canvas)", minHeight: "100vh" }}>
        <style>{`@scope (.workspace-fixture-root) { ${catalogCss}\n${workspaceCss} }`}</style>
        <WorkspaceLayout
          queue={queue}
          selectionKey={editor?.address && addressKey(editor.address)}
          onSelectRow={(row: { address: Address }) => actions.open({ address: row.address })}
          reading={reading} onBack={() => setReading(false)}
          modeLabel="扩展素材库"
          theme={theme}
          onToggleTheme={() => setTheme(current => (current === "dark" ? "light" : "dark") )}
          status={status}
          statusTone={status.startsWith("模拟复制") ? "success" : "warning"}
          syncControls={<button type="button" className="catalog-button" onClick={() => setStatus("已检查同步队列")}>立即同步</button>}
          toolbar={
            <>
              <button type="button" className="catalog-button create-note" onClick={() => actions.open({})}>新建批注</button>
            </>
          }
          catalog={
            <Catalog
              queue={queue}
              connection={connection}
              accepts={undefined}
              selected={editor.address && addressKey(editor.address)}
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
          {reading && <ResourceEditor
            reviewControl={editor.snapshot?.stamp ? <ReviewControl queue={queue} snapshot={editor.snapshot}/> : null}
            editor={editor}
            busy={false}
            connection={connection}
            actions={actions}
            picker={null}
            setPicker={() => {}}
            onError={setStatus}
            copiedKey={copiedKey}
          />}
        </WorkspaceLayout>
      </div>
    </QueryClientProvider>
  );
}
