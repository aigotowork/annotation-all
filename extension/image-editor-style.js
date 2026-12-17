(() => {
  if (globalThis.AnnotationImageEditorStyle) return;

  const EDITOR_STYLE_ID = "ba-image-editor-tokens";
  const EDITOR_STYLES = `
    .image-review {
      --ba-surface: #ffffff;
      --ba-surface-elevated: #ffffff;
      --ba-surface-subtle: #f5f6f8;
      --ba-surface-input: rgba(23, 24, 28, 0.04);
      --ba-surface-hover: rgba(23, 24, 28, 0.06);
      --ba-surface-active: rgba(23, 24, 28, 0.12);
      --ba-surface-scrim: rgba(15, 23, 42, 0.32);
      --ba-ink: #17181c;
      --ba-ink-muted: rgba(23, 24, 28, 0.66);
      --ba-ink-subtle: rgba(23, 24, 28, 0.48);
      --ba-ink-on-accent: #ffffff;
      --ba-border: rgba(23, 24, 28, 0.12);
      --ba-border-strong: rgba(23, 24, 28, 0.24);
      --ba-accent: #2563eb;
      --ba-accent-foreground: #1d4ed8;
      --ba-action: #1d4ed8;
      --ba-action-hover: #1e40af;
      --ba-accent-soft: rgba(37, 99, 235, 0.12);
      --ba-danger: #dc2626;
      --ba-danger-soft: rgba(220, 38, 38, 0.12);
      --ba-radius-sm: 6px;
      --ba-radius-md: 10px;
      --ba-radius-lg: 14px;
      --ba-radius-pill: 9999px;
      --ba-shadow-sm: 0 1px 4px rgba(15, 23, 42, 0.08);
      --ba-shadow-md: 0 4px 16px rgba(15, 23, 42, 0.12);
      --ba-shadow-panel: 0 8px 32px rgba(15, 23, 42, 0.16);

      position: fixed;
      inset: 0;
      display: grid;
      grid-template-rows: minmax(0, 1fr) auto auto;
      justify-items: center;
      gap: 10px;
      z-index: 10;
      pointer-events: auto;
      padding: 12px;
      background: var(--ba-surface-subtle);
      color: var(--ba-ink);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }

    .image-review[data-theme="dark"] {
      --ba-surface: #1e1f22;
      --ba-surface-elevated: #282a2e;
      --ba-surface-subtle: #16171a;
      --ba-surface-input: rgba(255, 255, 255, 0.06);
      --ba-surface-hover: rgba(255, 255, 255, 0.1);
      --ba-surface-active: rgba(255, 255, 255, 0.16);
      --ba-surface-scrim: rgba(0, 0, 0, 0.52);
      --ba-ink: #f5f6f8;
      --ba-ink-muted: rgba(245, 246, 248, 0.68);
      --ba-ink-subtle: rgba(245, 246, 248, 0.48);
      --ba-ink-on-accent: #ffffff;
      --ba-border: rgba(255, 255, 255, 0.12);
      --ba-border-strong: rgba(255, 255, 255, 0.24);
      --ba-accent: #3c82f7;
      --ba-accent-foreground: #60a5fa;
      --ba-action: #2563eb;
      --ba-action-hover: #1d4ed8;
      --ba-accent-soft: rgba(60, 130, 247, 0.2);
      --ba-danger: #ff6b6b;
      --ba-danger-soft: rgba(255, 107, 107, 0.18);
      --ba-shadow-sm: 0 1px 4px rgba(0, 0, 0, 0.2);
      --ba-shadow-md: 0 4px 16px rgba(0, 0, 0, 0.28);
      --ba-shadow-panel: 0 8px 32px rgba(0, 0, 0, 0.36);
    }

    .image-review .image-stage {
      width: 100%;
      height: 100%;
      overflow: auto;
      overscroll-behavior: contain;
      position: relative;
      display: grid;
      place-items: center;
    }

    .image-review .image-board {
      display: flex;
      min-width: 100%;
      min-height: 100%;
      width: max-content;
      height: max-content;
      padding: 12px;
      background: transparent;
    }

    .image-review .image-picture {
      position: relative;
      margin: auto;
      flex: none;
      width: 0;
      background: var(--ba-surface);
      border-radius: var(--ba-radius-sm);
      box-shadow: var(--ba-shadow-md);
    }

    .image-review .image-zoom {
      position: absolute;
      top: 18px;
      right: 22px;
      z-index: 1;
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 3px;
      border: 1px solid var(--ba-border);
      border-radius: var(--ba-radius-md);
      background: var(--ba-surface);
      color: var(--ba-ink);
      box-shadow: var(--ba-shadow-md);
    }

    .image-review .image-controls {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-wrap: nowrap;
      gap: 4px;
      padding: 5px 8px;
      max-width: calc(100vw - 24px);
      border-radius: var(--ba-radius-pill);
      border: 1px solid var(--ba-border);
      background: var(--ba-surface-elevated);
      color: var(--ba-ink);
      box-shadow: var(--ba-shadow-panel);
    }

    .image-review .image-controls-divider {
      width: 1px;
      height: 18px;
      margin: 0 4px;
      background: var(--ba-border);
      flex-shrink: 0;
    }

    .image-review .image-controls [aria-label="添加定位评论"] {
      color: inherit;
    }

    .image-review .image-tool {
      display: grid;
      place-items: center;
      min-width: 32px;
      height: 32px;
      border-radius: var(--ba-radius-pill);
      border: 1px solid transparent;
      color: var(--ba-ink);
      background: transparent;
      font-size: 14px;
      transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease;
    }

    .image-review .image-tool:not(:disabled):hover {
      background: var(--ba-surface-hover);
    }

    .image-review .image-tool[aria-pressed="true"] {
      background: var(--ba-accent-soft);
      color: var(--ba-accent-foreground);
      border-color: var(--ba-accent);
    }

    .image-review .image-tool.image-close:not(:disabled):hover {
      background: var(--ba-danger-soft);
      color: var(--ba-danger);
    }

    .image-review .image-tool:focus-visible {
      outline: 2px solid var(--ba-accent);
      outline-offset: 2px;
    }

    .image-review .image-tool:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }

    .image-review .image-options {
      position: absolute;
      bottom: calc(100% + 8px);
      z-index: 2;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px;
      padding: 6px;
      width: max-content;
      max-width: min(420px, calc(100vw - 24px));
      border-radius: var(--ba-radius-md);
      border: 1px solid var(--ba-border);
      background: var(--ba-surface-elevated);
      color: var(--ba-ink);
      box-shadow: var(--ba-shadow-panel);
    }

    .image-review .image-options .image-tool {
      border-radius: var(--ba-radius-sm);
      font-size: 12px;
      padding: 0 8px;
    }

    .image-review .image-swatch::before {
      content: "";
      width: 18px;
      height: 18px;
      background: var(--swatch);
      border-radius: 50%;
      box-shadow: 0 0 0 1px var(--ba-border-strong);
    }

    .image-review .image-swatch[aria-pressed="true"]::before {
      outline: 2px solid var(--ba-accent);
      outline-offset: 2px;
    }

    .image-review .image-composer {
      width: min(738px, 100%);
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 14px;
      background: var(--ba-surface);
      color: var(--ba-ink);
      border: 1px solid var(--ba-border);
      border-radius: var(--ba-radius-lg);
      box-shadow: var(--ba-shadow-md);
    }

    .image-review .image-description,
    .image-review .image-text-form textarea {
      border: 0;
      width: 100%;
      min-width: 0;
      resize: vertical;
      padding: 5px 4px;
      font: inherit;
      color: var(--ba-ink);
      background: transparent;
      min-height: 44px;
      max-height: 115px;
      border-radius: var(--ba-radius-sm);
    }

    .image-review .image-description::placeholder,
    .image-review .image-text-form textarea::placeholder {
      color: var(--ba-ink-subtle);
    }

    .image-review .image-description:focus-visible,
    .image-review .image-text-form textarea:focus-visible {
      outline: 2px solid var(--ba-accent);
    }

    .image-review .image-file {
      border: 1px solid var(--ba-border);
      background: var(--ba-surface-subtle);
      color: var(--ba-ink);
    }

    .image-review .image-message {
      flex: 1;
      color: var(--ba-ink-muted);
      font-size: 12px;
    }

    .image-review .image-finish {
      background: var(--ba-action);
      color: var(--ba-ink-on-accent);
      border-radius: var(--ba-radius-pill);
    }

    .image-review .image-finish:not(:disabled):hover {
      background: var(--ba-action-hover);
      color: var(--ba-ink-on-accent);
    }

    .image-review .image-text-form {
      position: absolute;
      width: min(228px, 100%);
      padding: 6px;
      border-radius: var(--ba-radius-md);
      border: 1px solid var(--ba-border);
      background: var(--ba-surface-elevated);
      color: var(--ba-ink);
      box-shadow: var(--ba-shadow-panel);
    }

    .image-review .image-error-panel {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 10px;
      width: min(380px, calc(100vw - 48px));
      padding: 24px 20px;
      border-radius: var(--ba-radius-lg);
      border: 1px solid var(--ba-border);
      background: var(--ba-surface);
      color: var(--ba-ink);
      box-shadow: var(--ba-shadow-panel);
      margin: auto;
    }

    .image-review .image-error-icon {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: var(--ba-radius-pill);
      background: var(--ba-danger-soft);
      color: var(--ba-danger);
    }

    .image-review .image-error-title {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
      color: var(--ba-ink);
    }

    .image-review .image-error-detail {
      margin: 0;
      font-size: 12px;
      line-height: 1.5;
      color: var(--ba-ink-muted);
    }

    .image-review .image-error-actions {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      margin-top: 4px;
    }

    .image-review .image-error-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 32px;
      padding: 0 14px;
      border-radius: var(--ba-radius-pill);
      border: 1px solid var(--ba-border);
      background: var(--ba-surface-elevated);
      color: var(--ba-ink);
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
    }

    .image-review .image-error-btn:hover {
      background: var(--ba-surface-hover);
    }

    .image-review .image-error-btn-primary {
      border-color: transparent;
      background: var(--ba-action);
      color: var(--ba-ink-on-accent);
    }

    .image-review .image-error-btn-primary:hover {
      background: var(--ba-action-hover);
    }

    @media (max-width: 520px) {
      .image-review .image-controls {
        overflow-x: auto;
        justify-content: flex-start;
        scrollbar-width: none;
      }
      .image-review .image-controls::-webkit-scrollbar {
        display: none;
      }
    }
  `;

  function ensureEditorStyles(root) {
    if (!root || root.querySelector(`style[data-id="${EDITOR_STYLE_ID}"]`)) return;
    const style = document.createElement("style");
    style.dataset.id = EDITOR_STYLE_ID;
    style.textContent = EDITOR_STYLES;
    root.append(style);
  }

  function resolveTheme(root, options) {
    if (options?.theme === "dark" || options?.theme === "light") return options.theme;
    if (typeof options?.darkMode === "boolean") return options.darkMode ? "dark" : "light";
    const hostTheme = root?.host?.getAttribute?.("data-theme");
    if (hostTheme === "dark" || hostTheme === "light") return hostTheme;
    const themedChild = root?.querySelector?.("[data-theme]");
    const childTheme = themedChild?.getAttribute?.("data-theme");
    if (childTheme === "dark" || childTheme === "light") return childTheme;
    return "light";
  }

  globalThis.AnnotationImageEditorStyle = Object.freeze({
    EDITOR_STYLE_ID,
    EDITOR_STYLES,
    ensureEditorStyles,
    resolveTheme,
  });
})();
