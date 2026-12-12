import { IconButton, IconChevronLeft } from "../../design-system";
import type { LayoutContainer, LayoutScopePath } from "./types";
import type { LayoutScope } from "./layout-scope";
import { COMPONENT_MAP, type DesignPlacement } from "./types";
import { Wireframe } from "./preview/wireframe";
import { containerKey } from "./layout-scope";
import { LayoutComponentName } from "./layout-component-name";
import styles from "./styles.module.scss";

export function LayoutNavigation({
  scope,
  containers,
  onEnter,
  onReturn,
}: {
  scope: LayoutScope;
  containers: LayoutContainer[];
  onEnter: (container: LayoutContainer) => void;
  onReturn: (depth: number) => void;
}) {
  const depth = scope.path?.length ?? 0;

  return (
    <div className={styles.layoutNavigation}>
      <div className={styles.layoutNavRow}>
        {depth > 0 && (
          <IconButton
            label={depth === 1 ? "返回页面" : "返回上一层"}
            tooltip={depth === 1 ? "返回页面" : "返回上一层"}
            icon={<IconChevronLeft size={14} />}
            tone="secondary"
            size="sm"
            shape="rounded"
            onClick={() => onReturn(depth - 1)}
          />
        )}
        <nav aria-label="布局范围" className={styles.layoutBreadcrumb}>
          {scope.path ? (
            <button type="button" className={styles.breadcrumbLink} onClick={() => onReturn(0)}>
              页面
            </button>
          ) : (
            <span className={styles.breadcrumbCurrent} aria-current="location">
              页面
            </span>
          )}
          {scope.path?.map((container, index) => {
            const isLast = index === scope.path!.length - 1;
            return (
              <span key={containerKey(container)} className={styles.breadcrumbSegment}>
                <span className={styles.breadcrumbSep} aria-hidden="true">
                  /
                </span>
                {isLast ? (
                  <span className={styles.breadcrumbCurrent} aria-current="location">
                    {container.label}
                  </span>
                ) : (
                  <button
                    type="button"
                    className={styles.breadcrumbLink}
                    onClick={() => onReturn(index + 1)}
                  >
                    {container.label}
                  </button>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      {containers.length > 0 && (
        <div className={styles.layoutScopeChoices} aria-label="进入子容器">
          {containers.map((container) => (
            <button
              type="button"
              key={containerKey(container)}
              className={styles.scopeChip}
              onClick={() => onEnter(container)}
              title={container.selector ? `进入 ${container.label} (${container.selector})` : `进入 ${container.label}`}
            >
              进入 {container.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function LayoutScopePreview({
  scope,
  placements,
  dropTarget,
  wireframe,
  onNote,
}: {
  scope: LayoutScope;
  placements: DesignPlacement[];
  dropTarget?: DesignPlacement;
  wireframe?: boolean;
  onNote?: (item: DesignPlacement) => void;
}) {
  const scrollY = scope.document.defaultView!.scrollY;
  const bounds = scope.bounds;
  const position = (
    rect: { x: number; y: number; width: number; height: number },
  ) => {
    return {
      left: rect.x - window.scrollX,
      top: rect.y - scrollY,
      width: rect.width,
      height: rect.height,
    };
  };
  const previews = (item: DesignPlacement) => !scope.owns(item);

  return (
    <div
      className={`${styles.layoutScopePreview} ${wireframe ? styles.wireframe : ""}`}
      data-feedback-toolbar
    >
      {bounds && (
        <div className={styles.layoutScopeBounds} style={position(bounds)}>
          <span className={styles.scopeBoundsTag}>
            当前范围：{scope.path?.at(-1)?.label ?? "容器"}
          </span>
        </div>
      )}
      {dropTarget && (
        <div
          className={styles.layoutDropTarget}
          style={position(scope.showPlacement(dropTarget))}
        />
      )}
      {placements.filter(previews).map((item) => {
        const label = item.label || COMPONENT_MAP[item.type]?.label || item.type;
        return (
          <div
            key={item.id}
            data-layout-preview={item.id}
            className={styles.layoutNestedPlacement}
            style={position(scope.showPlacement(item))}
          >
            <LayoutComponentName
              className={styles.componentName}
              label={label}
              hasNote={!!item.text}
              onOpen={onNote && (() => onNote(item))}
            />
            {item.type !== "element" && (
              <div className={styles.placementContent} aria-hidden="true">
                <Wireframe
                  type={item.type}
                  width={item.width}
                  height={item.height}
                  text={item.text}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
