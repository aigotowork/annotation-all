import { forwardRef, type ReactNode } from "react";
import type { ActionTone, StatusTone } from "../../contracts";
import { Tooltip, type TooltipSide } from "../tooltip";
import { useEnsureStyles } from "../../styles/install";
import styles, { css } from "./styles.module.scss";

export interface MonogramBadgeProps {
  glyph: string;
  tone?: ActionTone | StatusTone;
  size?: "sm" | "md";
  shape?: "circle" | "rounded";
  className?: string;
}

export const MonogramBadge = ({
  glyph,
  tone = "secondary",
  size = "sm",
  shape = "circle",
  className = "",
}: MonogramBadgeProps) => {
  const styleRef = useEnsureStyles("ba-icon-button", css);
  const symbol = Array.from(glyph.trim())[0] ?? "";
  return (
    <span
      ref={styleRef}
      aria-hidden="true"
      className={[
        styles.monogram,
        styles[`monogram_${size}`],
        styles[`monogram_${shape}`],
        styles[`monogramTone_${tone}`],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {symbol}
    </span>
  );
};

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children" | "onClick"> {
  label: string;
  icon?: ReactNode;
  monogram?: string;
  tone?: ActionTone;
  size?: "sm" | "md";
  shape?: "circle" | "rounded";
  active?: boolean;
  loading?: boolean;
  tooltip?: string;
  tooltipSide?: TooltipSide;
  requireTrusted?: boolean;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    label,
    icon,
    monogram,
    tone = "secondary",
    size = "sm",
    shape = "circle",
    active = false,
    loading = false,
    disabled = false,
    tooltip,
    tooltipSide = "top",
    requireTrusted = false,
    className = "",
    type = "button",
    onClick,
    "aria-label": ariaLabel,
    ...rest
  },
  forwardedRef,
) {
  const styleRef = useEnsureStyles("ba-icon-button", css);
  const isDisabled = disabled || loading;

  const setRef = (node: HTMLButtonElement | null) => {
    styleRef(node);
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) return;
    if (requireTrusted && !event.nativeEvent.isTrusted) return;
    onClick?.(event);
  };

  const button = (
    <button
      ref={setRef}
      type={type}
      disabled={isDisabled}
      aria-label={ariaLabel ?? label}
      aria-pressed={active || undefined}
      aria-busy={loading || undefined}
      data-active={active ? "true" : undefined}
      data-loading={loading ? "true" : undefined}
      className={[
        styles.iconButton,
        styles[`size_${size}`],
        styles[`shape_${shape}`],
        styles[`tone_${tone}`],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={handleClick}
      {...rest}
    >
      {loading ? (
        <span className={styles.spinner} aria-hidden="true" />
      ) : icon ? (
        <span className={styles.iconSlot} aria-hidden="true">
          {icon}
        </span>
      ) : monogram ? (
        <MonogramBadge glyph={monogram} tone={tone} size={size} shape={shape} />
      ) : (
        <MonogramBadge glyph={label} tone={tone} size={size} shape={shape} />
      )}
    </button>
  );

  return (
    <Tooltip content={tooltip ?? label} side={tooltipSide} className={styles.tooltipWrap}>
      {button}
    </Tooltip>
  );
});
