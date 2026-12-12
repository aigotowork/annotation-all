import {
  designSystemCss,
  FloatingCard,
  IconButton,
  IconChevronLeft,
  IconClose,
  IconPlus,
} from "../../design-system";
import type { StructureActions, StructureViewModel } from "./types";
import styles, { css } from "./styles.module.scss";

export const structureOverlayCss = designSystemCss + "\n" + css;

const IconMinus = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3.5 8h9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

/** Component structure outlines and compact inspector backed by shared design-system tokens. */
export function ComponentStructureOverlay({
  model,
  actions,
}: {
  model: StructureViewModel;
  actions: StructureActions;
}) {
  if (!model.visible) return null;

  const theme = model.darkMode ? "dark" : "light";
  const labelRows: { left: number; top: number; width: number }[] = [];
  const firstLevel = model.tree[0]?.level ?? 0;
  const outlines = model.tree.filter((entry) => entry.host);
  const activeComponentId = model.focused ?? model.components.at(-1)?.id ?? null;

  const focusedIndex = model.focused
    ? model.components.findIndex((entry) => entry.id === model.focused)
    : -1;
  const visibleComponents =
    focusedIndex >= 0 ? model.components.slice(0, focusedIndex + 1) : model.components;

  const inspectorStyle = model.toolbarPosition
    ? {
        left: model.toolbarPosition.x,
        right: "auto",
        ...(model.toolbarPosition.y < 430
          ? { top: model.toolbarPosition.y + 64, bottom: "auto" }
          : { bottom: `calc(100vh - ${model.toolbarPosition.y}px + 8px)` }),
      }
    : undefined;

  return (
    <div data-theme={theme} className={styles.root}>
      {model.highlightRect && (
        <div
          className={styles.highlight}
          style={{
            left: model.highlightRect.x,
            top: model.highlightRect.y,
            width: model.highlightRect.width,
            height: model.highlightRect.height,
          }}
        />
      )}

      {outlines.map(({ id, name, host }) => {
        const { x: left, y: top, width, height } = host!;
        const focused = model.focused === id;
        const labelWidth = Math.min(174, name.length * 7 + 20) + (focused ? 16 : 0);
        const labelLeft = Math.max(4, left);
        let labelTop = top < 24 ? Math.max(4, top) + 4 : top - 24;

        for (const label of labelRows) {
          if (
            labelLeft < label.left + label.width &&
            labelLeft + labelWidth > label.left &&
            Math.abs(labelTop - label.top) < 22
          ) {
            labelTop = label.top + 22;
          }
        }
        labelRows.push({ left: labelLeft, top: labelTop, width: labelWidth });

        return (
          <div
            key={id}
            data-ba-component-outline={name}
            className={`${styles.componentOutline} ${focused ? styles.componentOutlineSelected : ""}`}
            style={{ left, top, width, height }}
          >
            <div
              className={`${styles.componentOutlineLabel} ${focused ? styles.componentOutlineLabelFocused : ""}`}
              style={{ left: labelLeft - left, top: labelTop - top }}
            >
              <button
                type="button"
                className={styles.outlineButton}
                aria-label={focused ? `完整路径，${name}` : `聚焦 ${name}`}
                onClick={() => (focused ? actions.onReturnToFullPath() : actions.onFocus(id))}
              >
                {focused ? `← ${name}` : name}
              </button>
            </div>
          </div>
        );
      })}

      <FloatingCard
        theme={theme}
        padding="compact"
        elevation="panel"
        role="region"
        aria-label="所选元素的组件路径"
        className={styles.inspector}
        style={inspectorStyle}
      >
        <div className={styles.header}>
          <strong className={styles.title}>组件结构</strong>
          <div className={styles.headerActions}>
            {model.focused !== null && (
              <IconButton
                label="完整路径"
                tooltip="返回完整路径"
                icon={<IconChevronLeft size={14} />}
                tone="secondary"
                size="sm"
                shape="rounded"
                onClick={actions.onReturnToFullPath}
              />
            )}
            <IconButton
              label="退出组件结构"
              tooltip="退出组件结构"
              icon={<IconClose size={14} />}
              tone="secondary"
              size="sm"
              shape="circle"
              onClick={() => actions.onClose?.()}
            />
          </div>
        </div>

        <ol className={styles.breadcrumbs} aria-label="当前组件路径">
          {visibleComponents.length > 0 ? (
            visibleComponents.map(({ id, name, source }, index) => {
              const isCurrent = index === visibleComponents.length - 1;
              return (
                <li key={id}>
                  <button
                    type="button"
                    className={`${styles.breadcrumbButton} ${isCurrent ? styles.breadcrumbCurrent : ""}`}
                    aria-current={isCurrent ? "location" : undefined}
                    title={source ?? undefined}
                    onClick={() => actions.onFocus(id)}
                  >
                    {name}
                  </button>
                </li>
              );
            })
          ) : model.active ? (
            model.dom?.map(({ tag, id }, index) => (
              <li key={index} className={styles.domItem}>
                {id ? `${tag}#${id}` : tag}
              </li>
            ))
          ) : (
            <li className={styles.emptyHint}>点选一个页面元素</li>
          )}
        </ol>

        {model.tree.length > 0 && (
          <>
            <div className={styles.depthControls}>
              <span className={styles.depthLabel}>深度 {model.depth}</span>
              <div className={styles.depthButtons}>
                <IconButton
                  label="折叠一层"
                  tooltip="折叠一层"
                  icon={<IconMinus size={14} />}
                  tone="secondary"
                  size="sm"
                  shape="rounded"
                  disabled={model.depth <= 1}
                  onClick={() => actions.onSetDepth(model.depth - 1)}
                />
                <IconButton
                  label="展开一层"
                  tooltip="展开一层"
                  icon={<IconPlus size={14} />}
                  tone="secondary"
                  size="sm"
                  shape="rounded"
                  disabled={model.depth >= 20}
                  onClick={() => actions.onSetDepth(model.depth + 1)}
                />
              </div>
            </div>

            <ol className={styles.tree} aria-label="组件子树">
              {model.tree.map(({ id, name, level }) => {
                const pressed = activeComponentId === id;
                return (
                  <li key={id} style={{ paddingInlineStart: (level - firstLevel) * 12 }}>
                    <button
                      type="button"
                      className={styles.treeButton}
                      aria-label={`聚焦 ${name}`}
                      aria-pressed={pressed}
                      onClick={() => actions.onFocus(id)}
                    >
                      {name}
                    </button>
                  </li>
                );
              })}
            </ol>
          </>
        )}

        {model.active && model.canAnnotate !== false && (
          <button type="button" className={styles.primary} onClick={actions.onAnnotate}>
            批注此元素
          </button>
        )}
      </FloatingCard>
    </div>
  );
}
