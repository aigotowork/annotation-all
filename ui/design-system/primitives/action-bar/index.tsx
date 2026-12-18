import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActionBarPolicy,
  invokeAction,
  type ActionDensity,
  type ActionDescriptor,
} from "../../contracts";
import { IconMoreHorizontal } from "../../icons";
import { IconButton, MonogramBadge } from "../icon-button";
import { useEnsureStyles } from "../../styles/install";
import styles, { css } from "./styles.module.scss";

export interface AdaptiveActionBarProps {
  actions: ActionDescriptor[];
  density?: ActionDensity;
  maxInline?: number;
  leadingDanger?: boolean;
  leadingSlot?: ReactNode;
  overflowLabel?: string;
  ariaLabel?: string;
  className?: string;
}

export const AdaptiveActionBar = ({
  actions,
  density = "default",
  maxInline,
  leadingDanger = false,
  leadingSlot,
  overflowLabel = "更多操作",
  ariaLabel = "操作栏",
  className = "",
}: AdaptiveActionBarProps) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const styleRef = useEnsureStyles("ba-action-bar", css);

  const partitioned = useMemo(() => {
    const policy = new ActionBarPolicy(actions, { density, maxInline });
    return policy.partition();
  }, [actions, density, maxInline]);

  const leadingDangerAction =
    leadingDanger && partitioned.danger.length > 0 ? partitioned.danger[0] : null;
  const overflowDangerActions = leadingDanger
    ? partitioned.danger.slice(1)
    : partitioned.danger;
  const overflowItems = partitioned.overflow;
  const hasOverflow = overflowItems.length > 0 || overflowDangerActions.length > 0;

  useEffect(() => {
    if (!menuOpen) return;
    const node = rootRef.current;
    const doc = node?.ownerDocument ?? document;

    const handlePointerDown = (event: PointerEvent) => {
      const path = typeof event.composedPath === "function" ? event.composedPath() : [];
      if (node && (path.includes(node) || node.contains(event.target as Node))) return;
      setMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setMenuOpen(false);
      }
    };

    doc.addEventListener("pointerdown", handlePointerDown, true);
    doc.addEventListener("keydown", handleKeyDown, true);
    return () => {
      doc.removeEventListener("pointerdown", handlePointerDown, true);
      doc.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [menuOpen]);

  const setBarRef = (node: HTMLDivElement | null) => {
    rootRef.current = node;
    styleRef(node);
  };

  const controlSize = density === "compact" ? "sm" : "md";
  const hasLeading = Boolean(leadingSlot || leadingDangerAction);
  const isTextOnly = (action: ActionDescriptor) => !action.icon && !action.monogram;

  return (
    <div
      ref={setBarRef}
      role="toolbar"
      aria-label={ariaLabel}
      data-density={density}
      className={[styles.bar, styles[`density_${density}`], className].filter(Boolean).join(" ")}
    >
      {hasLeading && (
        <div className={styles.leading}>
          {leadingDangerAction && (
            <IconButton
              key={leadingDangerAction.id}
              label={leadingDangerAction.label}
              aria-label={leadingDangerAction.ariaLabel ?? leadingDangerAction.label}
              tooltip={leadingDangerAction.tooltip ?? leadingDangerAction.label}
              icon={leadingDangerAction.icon}
              monogram={leadingDangerAction.monogram}
              tone="danger"
              size={controlSize}
              shape="circle"
              disabled={leadingDangerAction.disabled}
              loading={leadingDangerAction.loading}
              active={leadingDangerAction.active}
              requireTrusted={leadingDangerAction.requireTrusted}
              onClick={(event) => invokeAction(leadingDangerAction, event)}
            />
          )}
          {leadingSlot}
        </div>
      )}

      <div className={styles.trailing}>
        {partitioned.inline.map((action) =>
          isTextOnly(action) ? (
            <button
              key={action.id}
              type="button"
              disabled={action.disabled || action.loading}
              aria-label={action.ariaLabel ?? action.label}
              className={styles.secondaryButton}
              onClick={(event) => invokeAction(action, event)}
            >
              <span>{action.label}</span>
            </button>
          ) : (
            <IconButton
              key={action.id}
              label={action.label}
              aria-label={action.ariaLabel ?? action.label}
              tooltip={action.tooltip ?? action.label}
              icon={action.icon}
              monogram={action.monogram}
              tone={action.tone ?? "secondary"}
              size={controlSize}
              shape="circle"
              disabled={action.disabled}
              loading={action.loading}
              active={action.active}
              requireTrusted={action.requireTrusted}
              onClick={(event) => invokeAction(action, event)}
            />
          ),
        )}

        {hasOverflow && (
          <div className={styles.overflowWrap}>
            <IconButton
              label={overflowLabel}
              icon={<IconMoreHorizontal size={16} />}
              tone="secondary"
              size={controlSize}
              shape="circle"
              active={menuOpen}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            />
            {menuOpen && (
              <div className={styles.menu} role="menu" aria-label={overflowLabel}>
                {overflowItems.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    role="menuitem"
                    disabled={action.disabled || action.loading}
                    className={[
                      styles.menuItem,
                      action.active ? styles.menuItemActive : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={(event) => {
                      setMenuOpen(false);
                      invokeAction(action, event);
                    }}
                  >
                    <span className={styles.menuIcon} aria-hidden="true">
                      {action.icon ? (
                        action.icon
                      ) : action.monogram ? (
                        <MonogramBadge glyph={action.monogram} size="sm" shape="circle" />
                      ) : null}
                    </span>
                    <span className={styles.menuLabel}>{action.label}</span>
                  </button>
                ))}

                {overflowDangerActions.length > 0 && (
                  <>
                    {overflowItems.length > 0 && (
                      <div className={styles.menuDivider} role="separator" />
                    )}
                    {overflowDangerActions.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        role="menuitem"
                        disabled={action.disabled || action.loading}
                        className={[styles.menuItem, styles.menuItemDanger].join(" ")}
                        onClick={(event) => {
                          setMenuOpen(false);
                          invokeAction(action, event);
                        }}
                      >
                        <span className={styles.menuIcon} aria-hidden="true">
                          {action.icon ? (
                            action.icon
                          ) : action.monogram ? (
                            <MonogramBadge
                              glyph={action.monogram}
                              tone="danger"
                              size="sm"
                              shape="circle"
                            />
                          ) : null}
                        </span>
                        <span className={styles.menuLabel}>{action.label}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {partitioned.primary &&
          (density === "compact" && (partitioned.primary.icon || partitioned.primary.monogram) ? (
            <IconButton
              key={partitioned.primary.id}
              label={partitioned.primary.label}
              aria-label={partitioned.primary.ariaLabel ?? partitioned.primary.label}
              tooltip={partitioned.primary.tooltip ?? partitioned.primary.label}
              icon={partitioned.primary.icon}
              monogram={partitioned.primary.monogram}
              tone={partitioned.primary.tone ?? "primary"}
              size={controlSize}
              shape="circle"
              disabled={partitioned.primary.disabled}
              loading={partitioned.primary.loading}
              active={partitioned.primary.active}
              requireTrusted={partitioned.primary.requireTrusted}
              onClick={(event) => invokeAction(partitioned.primary!, event)}
            />
          ) : (
            <button
              key={partitioned.primary.id}
              type="button"
              disabled={partitioned.primary.disabled || partitioned.primary.loading}
              aria-label={partitioned.primary.ariaLabel ?? partitioned.primary.label}
              aria-busy={partitioned.primary.loading || undefined}
              className={[
                styles.primaryButton,
                partitioned.primary.tone === "danger" ? styles.primaryDanger : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={(event) => invokeAction(partitioned.primary!, event)}
            >
              {partitioned.primary.icon && (
                <span className={styles.primaryIcon} aria-hidden="true">
                  {partitioned.primary.icon}
                </span>
              )}
              <span>{partitioned.primary.label}</span>
            </button>
          ))}
      </div>
    </div>
  );
};
