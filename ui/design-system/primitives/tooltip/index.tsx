import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ThemeMode } from "../../contracts";
import { originalSetTimeout } from "../../motion/page-motion";

export type TooltipSide = "top" | "bottom" | "left" | "right";

export interface TooltipProps extends React.HTMLAttributes<HTMLSpanElement> {
  content: string;
  side?: TooltipSide;
  delayMs?: number;
  children: React.ReactNode;
}

function detectTheme(el: HTMLElement | null): ThemeMode {
  if (!el) return "dark";
  const local = el.closest<HTMLElement>("[data-theme]")?.getAttribute("data-theme");
  if (local === "light" || local === "dark") return local;
  const root = el.getRootNode();
  if (root instanceof ShadowRoot) {
    const hostTheme = root.host?.getAttribute("data-theme");
    if (hostTheme === "light" || hostTheme === "dark") return hostTheme;
  }
  const docTheme = document.documentElement.getAttribute("data-theme");
  return docTheme === "light" ? "light" : "dark";
}

export const Tooltip = ({
  content,
  side = "top",
  delayMs = 350,
  children,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  ...props
}: TooltipProps) => {
  const [visible, setVisible] = useState(false);
  const [shouldRender, setShouldRender] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLSpanElement>(null);
  const timeoutRef = useRef<ReturnType<typeof originalSetTimeout> | null>(null);
  const exitTimeoutRef = useRef<ReturnType<typeof originalSetTimeout> | null>(null);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setTheme(detectTheme(el));
    const offset = 8;
    if (side === "bottom") {
      setPosition({ top: rect.bottom + offset, left: rect.left + rect.width / 2 });
    } else if (side === "left") {
      setPosition({ top: rect.top + rect.height / 2, left: rect.left - offset });
    } else if (side === "right") {
      setPosition({ top: rect.top + rect.height / 2, left: rect.right + offset });
    } else {
      setPosition({ top: rect.top - offset, left: rect.left + rect.width / 2 });
    }
  };

  const openTooltip = (immediate = false) => {
    if (!content) return;
    setShouldRender(true);
    if (exitTimeoutRef.current) {
      clearTimeout(exitTimeoutRef.current);
      exitTimeoutRef.current = null;
    }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    updatePosition();
    if (immediate) {
      setVisible(true);
    } else {
      timeoutRef.current = originalSetTimeout(() => {
        setVisible(true);
      }, delayMs);
    }
  };

  const closeTooltip = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setVisible(false);
    exitTimeoutRef.current = originalSetTimeout(() => {
      setShouldRender(false);
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (exitTimeoutRef.current) clearTimeout(exitTimeoutRef.current);
    };
  }, []);

  const transformBySide: Record<TooltipSide, string> = {
    top: "translate(-50%, -100%)",
    bottom: "translate(-50%, 0)",
    left: "translate(-100%, -50%)",
    right: "translate(0, -50%)",
  };

  const isLight = theme === "light";

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={(event) => {
          openTooltip(false);
          onMouseEnter?.(event);
        }}
        onMouseLeave={(event) => {
          closeTooltip();
          onMouseLeave?.(event);
        }}
        onFocus={(event) => {
          openTooltip(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          closeTooltip();
          onBlur?.(event);
        }}
        {...props}
      >
        {children}
      </span>
      {shouldRender &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="tooltip"
            data-feedback-toolbar
            data-theme={theme}
            style={{
              position: "fixed",
              top: position.top,
              left: position.left,
              transform: transformBySide[side],
              padding: "5px 9px",
              background: isLight ? "var(--ba-surface-elevated, #ffffff)" : "var(--ba-surface-elevated, #282a2e)",
              color: isLight ? "var(--ba-ink, #17181c)" : "var(--ba-ink, #f5f6f8)",
              border: `1px solid ${isLight ? "var(--ba-border, rgba(23, 24, 28, 0.12))" : "var(--ba-border, rgba(255, 255, 255, 0.12))"}`,
              fontSize: "11px",
              fontWeight: 400,
              lineHeight: "15px",
              fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
              borderRadius: "var(--ba-radius-sm, 6px)",
              width: "max-content",
              maxWidth: "220px",
              textAlign: "left",
              zIndex: 100020,
              pointerEvents: "none",
              boxShadow: isLight
                ? "var(--ba-shadow-md, 0 4px 16px rgba(15, 23, 42, 0.12))"
                : "var(--ba-shadow-md, 0 4px 16px rgba(0, 0, 0, 0.28))",
              opacity: visible ? 1 : 0,
              transition: "opacity var(--ba-duration-fast, 150ms) ease",
            }}
          >
            {content}
          </div>,
          document.body,
        )}
    </>
  );
};
