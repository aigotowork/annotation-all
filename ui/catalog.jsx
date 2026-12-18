import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { ResourceAddress } from "../extension/domain/resource-address.js";
import {
  EmptyState,
  IconButton,
  IconChevronLeft,
  IconChevronRight,
  useEnsureStyles,
} from "./design-system/index.ts";
import { css as tokensCss } from "./design-system/tokens.scss";
import { Search } from "lucide-react";

export const addressKey = (address) => ResourceAddress.from(address).key;
export const entryLabel = (entry) => `${addressKey(entry.address)} · ${entry.title}`;
export const createCatalogCache = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 5000 } } });

const taskBadgeMap = {
  review: { label: "待验收", tone: "accent" },
  running: { label: "处理中", tone: "info" },
  dispatched: { label: "已投递", tone: "info" },
  queued: { label: "排队中", tone: "neutral" },
  blocked: { label: "需补充", tone: "warning" },
  failed: { label: "失败", tone: "danger" },
  unbound: { label: "未绑定", tone: "warning" },
  resolved: { label: "已解决", tone: "success" },
};

const inboxFilters = [
  ["all", "全部"],
  ["review", "待验收"],
  ["active", "处理中"],
  ["attention", "需处理"],
  ["unsent", "未提交"],
  ["resolved", "已解决"],
];

function matchesTaskFilter(row, filter) {
  if (filter === "all") return true;
  const status = row.task?.status;
  if (filter === "review") return status === "review";
  if (filter === "active") return ["queued", "dispatched", "running"].includes(status);
  if (filter === "attention") return ["blocked", "failed", "unbound"].includes(status);
  if (filter === "unsent") return !status;
  if (filter === "resolved") return status === "resolved";
  return true;
}

export const Action = forwardRef(function Action(
  { children, onClick, className = "catalog-button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={className}
      {...props}
      onClick={(event) => {
        if (event.nativeEvent.isTrusted) onClick?.(event);
      }}
    >
      {children}
    </button>
  );
});

export function Catalog({
  connection,
  onSelect,
  accepts,
  selected,
  autoFocus = false,
  renderRowActions,
  onBatchRemove = undefined,
  inboxMode = false,
}) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState("");
  const [taskFilter, setTaskFilter] = useState("all");
  const [appFilter, setAppFilter] = useState("");
  const [trail, setTrail] = useState([]);
  const input = useRef(null);
  const back = useRef(null);
  const moveFocus = useRef(autoFocus);
  const tokenRef = useEnsureStyles("ba-tokens", tokensCss);
  const scope = trail.at(-1);
  const labels = useQuery({
    queryKey: ["resource-kinds"],
    queryFn: () => connection.kinds(),
    staleTime: Infinity,
  });
  const results = useQuery({
    queryKey: scope
      ? ["catalog", "children", addressKey(scope.address)]
      : ["catalog", "search", text.trim(), kind],
    queryFn: () =>
      scope
        ? connection.library.resource(scope.address).browse()
        : connection.library.search({ text: text.trim(), kind }),
    refetchInterval: connection.catalogRefreshInterval,
  });

  useEffect(() => {
    if (moveFocus.current) (scope ? back : input).current?.focus();
    moveFocus.current = false;
  }, [scope]);

  function visit(next) {
    moveFocus.current = true;
    setTrail(next);
  }

  const entries = scope ? results.data?.children : results.data;
  const apps = useMemo(() => {
    if (!inboxMode || scope || !Array.isArray(entries)) return [];
    const map = new Map();
    let hasAnonymous = false;
    for (const row of entries) {
      if (row.appinfo?.appId) {
        const key = `${row.appinfo.appId}${row.appinfo.projectId ? `/${row.appinfo.projectId}` : ""}`;
        if (!map.has(key)) map.set(key, row.appinfo.displayName || key);
      } else {
        hasAnonymous = true;
      }
    }
    const list = [...map.entries()];
    if (hasAnonymous) list.push(["__none__", "未声明应用"]);
    return list;
  }, [entries, inboxMode, scope]);

  const rows = useMemo(() => {
    if (!Array.isArray(entries)) return entries;
    if (!inboxMode || scope) return entries;
    return entries.filter((row) => {
      if (!matchesTaskFilter(row, taskFilter)) return false;
      if (!appFilter) return true;
      if (appFilter === "__none__") return !row.appinfo?.appId;
      const key = `${row.appinfo?.appId ?? ""}${row.appinfo?.projectId ? `/${row.appinfo.projectId}` : ""}`;
      return key === appFilter;
    });
  }, [entries, inboxMode, scope, taskFilter, appFilter]);

  const hasFilter = Boolean(text.trim() || kind || (inboxMode && (taskFilter !== "all" || appFilter)));
  const error = results.error ?? labels.error;
  const isRetrying = results.isFetching || labels.isFetching;

  function renderEmpty() {
    if (results.data?.state === "missing") {
      return <EmptyState compact tone="warning" title="素材缺失" />;
    }
    if (scope) {
      return <EmptyState compact tone="neutral" title="暂无内部素材" />;
    }
    if (hasFilter) {
      return (
        <EmptyState
          compact
          tone="neutral"
          title="无匹配反馈"
          action={{
            id: "clear-catalog-filter",
            label: "清除筛选",
            priority: "primary",
            tone: "secondary",
            requireTrusted: true,
            onSelect: () => {
              setText("");
              setKind("");
              setTaskFilter("all");
              setAppFilter("");
            },
          }}
        />
      );
    }
    return <EmptyState compact tone="neutral" title="暂无反馈" />;
  }

  return (
    <section ref={tokenRef} className="catalog-browser" aria-label="素材目录">
      {inboxMode && (
        <div className="inbox-title">
          <h2>{scope ? "内部素材" : "反馈收件箱"}</h2>
          <span>{rows?.length ?? 0}</span>
          {!scope && onBatchRemove && Array.isArray(rows) && rows.some((r) => r.task?.status === "resolved") && (
            <Action
              className="catalog-button"
              onClick={() => onBatchRemove(rows.filter((r) => r.task?.status === "resolved").map((r) => r.address))}
            >
              清理已解决（{rows.filter((r) => r.task?.status === "resolved").length}）
            </Action>
          )}
        </div>
      )}
      {scope ? (
        <div className="catalog-filters catalog-breadcrumb">
          <IconButton
            ref={back}
            label={trail.length === 1 ? "返回目录" : "返回上一级"}
            tooltip={trail.length === 1 ? "返回目录" : "返回上一级"}
            icon={<IconChevronLeft size={14} />}
            tone="secondary"
            size="sm"
            shape="circle"
            requireTrusted
            onClick={() => visit(trail.slice(0, -1))}
          />
          <span className="catalog-trail" title={trail.map(entryLabel).join(" / ")}>
            {trail.map(entryLabel).join(" / ")}
          </span>
        </div>
      ) : (
        <div className="catalog-filters">
          {inboxMode && <Search size={15} aria-hidden="true" />}
          <input
            ref={input}
            type="search"
            aria-label="搜索根素材"
            placeholder={inboxMode ? "搜索标题、编号或网址" : "搜索素材"}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          {inboxMode ? (
            apps.length > 0 && (
              <select aria-label="筛选应用" value={appFilter} onChange={(event) => setAppFilter(event.target.value)}>
                <option value="">全部应用</option>
                {apps.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            )
          ) : (
            <select aria-label="素材类型" value={kind} onChange={(event) => setKind(event.target.value)}>
              <option value="">全部类型</option>
              {Object.entries(labels.data ?? {}).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          )}
        </div>
      )}
      {inboxMode && !scope && (
        <div className="queue-tabs" role="group" aria-label="任务状态筛选">
          {inboxFilters.map(([value, label]) => (
            <Action
              key={value}
              className={`catalog-button ${taskFilter === value ? "queue-tab-active" : "queue-tab"}`}
              aria-pressed={taskFilter === value}
              onClick={() => setTaskFilter(value)}
            >
              {label}
            </Action>
          ))}
        </div>
      )}
      <div className="catalog-results" aria-label="素材结果" aria-busy={results.isPending}>
        {error ? (
          <div className="catalog-state" role="alert">
            <EmptyState
              compact
              tone="danger"
              title="加载失败"
              detail={error.message}
              action={{
                id: "retry-catalog",
                label: isRetrying ? "重试中…" : "重试",
                priority: "primary",
                tone: "primary",
                loading: isRetrying,
                disabled: isRetrying,
                requireTrusted: true,
                onSelect: () => {
                  if (labels.error) void labels.refetch();
                  void results.refetch();
                },
              }}
            />
          </div>
        ) : results.isPending ? (
          <div className="catalog-loading" role="status">
            <div className="catalog-loading-header">
              <span className="catalog-spinner" aria-hidden="true" />
              <span>正在加载反馈…</span>
            </div>
            <div className="catalog-skeleton-list" aria-hidden="true">
              <div className="catalog-skeleton-row" />
              <div className="catalog-skeleton-row" />
            </div>
          </div>
        ) : rows?.length ? (
          rows.map((row) => {
            const key = addressKey(row.address);
            const type = labels.data?.[row.kind] ?? row.kind;
            const badge = row.task?.status ? taskBadgeMap[row.task.status] : null;
            return (
              <div className="catalog-branch" key={key}>
                <Action
                  className="catalog-item"
                  disabled={accepts && !accepts(row)}
                  aria-current={selected === key || (inboxMode && !scope && selected?.startsWith(`${key}.`)) || undefined}
                  onClick={() => onSelect(row)}
                >
                  <span className="catalog-id">{inboxMode && "#"}{key}</span>
                  <span className="catalog-details">
                    <strong title={row.title}>{row.feedbackSummary || row.title}</strong>
                    {row.feedbackSummary && <small className="catalog-page-title" title={row.title}>{row.title}</small>}
                    {row.url && <small title={row.url}>{row.url}</small>}
                  </span>
                  <span className="catalog-kind">
                    {inboxMode && badge && (
                      <span className={`task-pill task-pill-${badge.tone}`}>{badge.label}</span>
                    )}
                    {inboxMode && row.appinfo?.displayName && (
                      <span className="app-chip">{row.appinfo.displayName}</span>
                    )}
                    {!inboxMode && <span>{type}</span>}
                    {inboxMode && row.updatedAt && (
                      <time>{new Date(row.updatedAt).toLocaleDateString("zh-CN", { month: "short", day: "numeric" })}</time>
                    )}
                  </span>
                </Action>
                {renderRowActions && (
                  <span className="catalog-row-actions">
                    {renderRowActions(row, { selected: selected === key })}
                  </span>
                )}
                {row.hasChildren && (
                  <IconButton
                    className="catalog-drill"
                    label={`查看内部：${entryLabel(row)}`}
                    aria-label={`查看内部：${entryLabel(row)}`}
                    tooltip="查看内部"
                    icon={<IconChevronRight size={14} />}
                    tone="secondary"
                    size="sm"
                    shape="circle"
                    requireTrusted
                    onClick={() => visit([...trail, row])}
                  />
                )}
              </div>
            );
          })
        ) : (
          <div className="catalog-state" role="status">
            {renderEmpty()}
          </div>
        )}
      </div>
    </section>
  );
}
