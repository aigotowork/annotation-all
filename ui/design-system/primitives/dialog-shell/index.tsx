import { forwardRef, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import type { ActionDescriptor, ThemeMode } from "../../contracts";
import { IconClose } from "../../icons";
import { IconButton } from "../icon-button";
import { AdaptiveActionBar } from "../action-bar";
import { useEnsureStyles } from "../../styles/install";
import styles, { css } from "./styles.module.scss";

export interface FloatingCardProps extends React.HTMLAttributes<HTMLDivElement> {
  theme?: ThemeMode;
  padding?: "none" | "compact" | "default";
  elevation?: "panel" | "popup";
  children: ReactNode;
}

export const FloatingCard = forwardRef<HTMLDivElement, FloatingCardProps>(function FloatingCard(
  {
    theme,
    padding = "default",
    elevation = "panel",
    className = "",
    children,
    ...rest
  },
  forwardedRef,
) {
  const styleRef = useEnsureStyles("ba-dialog-shell", css);

  const setRef = (node: HTMLDivElement | null) => {
    styleRef(node);
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  return (
    <div
      ref={setRef}
      data-theme={theme}
      className={[
        styles.floatingCard,
        styles[`pad_${padding}`],
        styles[`elev_${elevation}`],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </div>
  );
});

export interface DialogShellProps {
  open?: boolean;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  theme?: ThemeMode;
  width?: "sm" | "md" | "lg";
  onClose: () => void;
  closeLabel?: string;
  dismissOnBackdrop?: boolean;
  actions?: ActionDescriptor[];
  footerLeading?: ReactNode;
  className?: string;
  children: ReactNode;
}

export const DialogShell = ({
  open = true,
  title,
  subtitle,
  badge,
  theme,
  width = "md",
  onClose,
  closeLabel = "关闭",
  dismissOnBackdrop = false,
  actions,
  footerLeading,
  className = "",
  children,
}: DialogShellProps) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const styleRef = useEnsureStyles("ba-dialog-shell", css);

  useLayoutEffect(() => {
    if (!open) return;
    const node = dialogRef.current;
    if (!node) return;
    const root = node.getRootNode() as Document | ShadowRoot;
    const previous = root.activeElement as HTMLElement | null;
    const focusable = node.querySelector<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
    );
    focusable?.focus();
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  if (!open) return null;

  const setDialogRef = (node: HTMLDivElement | null) => {
    dialogRef.current = node;
    styleRef(node);
  };

  const hasFooter = Boolean((actions && actions.length > 0) || footerLeading);

  return (
    <div
      className={styles.backdrop}
      data-theme={theme}
      onClick={(event) => {
        if (dismissOnBackdrop && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={setDialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={[styles.dialog, styles[`width_${width}`], className]
          .filter(Boolean)
          .join(" ")}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose();
            return;
          }
          if (event.key !== "Tab") return;
          const controls = [
            ...event.currentTarget.querySelectorAll<HTMLElement>(
              'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
            ),
          ];
          const first = controls[0];
          const last = controls.at(-1);
          if (!first || !last) return;
          if (event.shiftKey && event.target === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && event.target === last) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        <div className={styles.header}>
          <div className={styles.headingGroup}>
            <div className={styles.titleRow}>
              <h2 id={titleId} className={styles.title}>
                {title}
              </h2>
              {badge && <span className={styles.badge}>{badge}</span>}
            </div>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
          <IconButton
            label={closeLabel}
            icon={<IconClose size={14} />}
            tone="secondary"
            size="sm"
            shape="circle"
            onClick={onClose}
          />
        </div>

        <div className={styles.body}>{children}</div>

        {hasFooter && (
          <div className={styles.footer}>
            <AdaptiveActionBar
              actions={actions ?? []}
              density="default"
              leadingSlot={footerLeading}
            />
          </div>
        )}
      </div>
    </div>
  );
};
