import type { ReactNode } from "react";
import { invokeAction, type ActionDescriptor, type StatusTone } from "../../contracts";
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCheckmarkCircle,
  IconClose,
  IconInfo,
} from "../../icons";
import { IconButton } from "../icon-button";
import { useEnsureStyles } from "../../styles/install";
import styles, { css } from "./styles.module.scss";

function defaultToneIcon(tone: StatusTone, size = 16): ReactNode {
  switch (tone) {
    case "danger":
      return <IconAlertCircle size={size} />;
    case "warning":
      return <IconAlertTriangle size={size} />;
    case "success":
      return <IconCheckmarkCircle size={size} />;
    case "info":
    case "neutral":
    default:
      return <IconInfo size={size} />;
  }
}

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  detail?: string;
  tone?: StatusTone;
  action?: ActionDescriptor;
  compact?: boolean;
  className?: string;
}

export const EmptyState = ({
  icon,
  title,
  detail,
  tone = "neutral",
  action,
  compact = false,
  className = "",
}: EmptyStateProps) => {
  const styleRef = useEnsureStyles("ba-status", css);

  return (
    <div
      ref={styleRef}
      className={[
        styles.emptyState,
        compact ? styles.emptyCompact : "",
        styles[`emptyTone_${tone}`],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span className={styles.emptyIcon} aria-hidden="true">
        {icon ?? defaultToneIcon(tone, compact ? 18 : 22)}
      </span>
      <p className={styles.emptyTitle}>{title}</p>
      {detail && <p className={styles.emptyDetail}>{detail}</p>}
      {action && (
        <button
          type="button"
          disabled={action.disabled || action.loading}
          aria-label={action.ariaLabel ?? action.label}
          className={[
            styles.recoveryButton,
            action.tone === "primary" ? styles.recoveryPrimary : "",
            action.tone === "danger" ? styles.recoveryDanger : "",
          ]
            .filter(Boolean)
            .join(" ")}
          onClick={(event) => invokeAction(action, event)}
        >
          {action.icon && (
            <span className={styles.buttonIcon} aria-hidden="true">
              {action.icon}
            </span>
          )}
          <span>{action.label}</span>
        </button>
      )}
    </div>
  );
};

export interface InlineBannerProps {
  tone?: StatusTone;
  title: string;
  detail?: string;
  icon?: ReactNode;
  action?: ActionDescriptor;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
}

export const InlineBanner = ({
  tone = "info",
  title,
  detail,
  icon,
  action,
  onDismiss,
  dismissLabel = "关闭提示",
  className = "",
}: InlineBannerProps) => {
  const styleRef = useEnsureStyles("ba-status", css);
  const role = tone === "danger" || tone === "warning" ? "alert" : "status";

  return (
    <div
      ref={styleRef}
      role={role}
      className={[styles.banner, styles[`bannerTone_${tone}`], className]
        .filter(Boolean)
        .join(" ")}
    >
      <span className={styles.bannerIcon} aria-hidden="true">
        {icon ?? defaultToneIcon(tone, 15)}
      </span>
      <div className={styles.bannerText}>
        <span className={styles.bannerTitle}>{title}</span>
        {detail && <span className={styles.bannerDetail}>{detail}</span>}
      </div>
      {action && (
        <button
          type="button"
          disabled={action.disabled || action.loading}
          aria-label={action.ariaLabel ?? action.label}
          className={styles.bannerAction}
          onClick={(event) => invokeAction(action, event)}
        >
          {action.label}
        </button>
      )}
      {onDismiss && (
        <IconButton
          label={dismissLabel}
          icon={<IconClose size={13} />}
          tone="secondary"
          size="sm"
          shape="circle"
          onClick={onDismiss}
        />
      )}
    </div>
  );
};
