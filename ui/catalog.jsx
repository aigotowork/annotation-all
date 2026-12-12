import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from "react";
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
import { CheckCheck, Search } from "lucide-react";

export const addressKey = (address) => ResourceAddress.from(address).key;
export const entryLabel = (entry) => `${addressKey(entry.address)} · ${entry.title}`;
export const createCatalogCache = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 5000 } } });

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

export function Catalog({ connection, onSelect, accepts, selected, autoFocus = false, renderRowActions, ...options }) {
  const { queue } = options;
  const [text, setText] = useState("");
  const [kind, setKind] = useState("");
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

  const filtered = queue && !scope && queue.filter !== "all";
  const entries = scope ? results.data?.children : results.data;
  const rows = filtered && entries ? queue.model.rows(entries, queue.filter) : entries;
  const hasFilter = Boolean(text.trim() || kind || filtered);
  const error = results.error ?? labels.error;
  const isRetrying = results.isFetching || labels.isFetching;
  const setCatalog = queue?.setCatalog;
  useLayoutEffect(() => {
    setCatalog?.(error || !entries ? null : { entries, internal: Boolean(scope) });
  }, [entries, error, scope, setCatalog]);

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
          title="无匹配素材"
          detail={filtered ? "处理状态仅适用于页面反馈和独立批注。" : undefined}
          action={{
            id: "clear-catalog-filter",
            label: "清除筛选",
            priority: "primary",
            tone: "secondary",
            requireTrusted: true,
            onSelect: () => {
              setText("");
              setKind("");
              queue?.setFilter("all");
            },
          }}
        />
      );
    }
    return <EmptyState compact tone="neutral" title="暂无素材" />;
  }

  return (
    <section ref={tokenRef} className="catalog-browser" aria-label="素材目录">
      {queue && <div className="inbox-title"><h2>{scope ? "内部素材" : "反馈收件箱"}</h2><span>{rows?.length}</span></div>}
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
          {queue && <Search size={15} aria-hidden="true"/>}
          <input
            ref={input}
            type="search"
            aria-label="搜索根素材"
            placeholder={queue ? "搜索标题、编号或网址" : "搜索素材"}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <select aria-label="素材类型" value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="">全部类型</option>
            {Object.entries(labels.data ?? {}).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}
      {queue && !scope && <div className="queue-tabs" role="group" aria-label="处理状态">
        {[["all", "全部"], ["open", "待处理"], ["done", "已处理"]].map(([value, label]) =>
          <Action key={value} className={`catalog-button ${queue.filter === value ? "queue-tab-active" : "queue-tab"}`} aria-pressed={queue.filter === value} onClick={() => queue.setFilter(value)}>{label}</Action>)}
      </div>}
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
              <span>正在加载素材…</span>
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
            return (
              <div className="catalog-branch" key={key}>
                <Action
                  className="catalog-item"
                  disabled={accepts && !accepts(row)}
                  aria-current={selected === key || (queue && !scope && selected?.startsWith(`${key}.`)) || undefined}
                  onClick={() => onSelect(row)}
                >
                  <span className="catalog-id">{queue && "#"}{key}</span>
                  <span className="catalog-details">
                    <strong title={row.title}>{row.title}</strong>
                    {row.url && <small title={row.url}>{row.url}</small>}
                  </span>
                  <span className="catalog-kind">{type}
                    {queue && row.updatedAt && <time>{new Date(row.updatedAt).toLocaleDateString("zh-CN", {month:"short", day:"numeric"})}</time>}
                    {queue?.model.done(row) && <CheckCheck size={15} aria-label="已处理"/>}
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
