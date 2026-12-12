import { IconButton, IconMoon, IconSun } from "../../design-system/index.ts";

export function WorkspaceLayout({
  modeLabel,
  syncControls,
  toolbar,
  status,
  statusTone = "neutral",
  theme = "dark",
  onToggleTheme,
  catalog,
  children,
}) {
  return (
    <div className="workspace-shell">
      <header className="workspace-header">
        <div className="workspace-brand">
          <span className="workspace-mark" aria-hidden="true">A</span>
          <h1>素材库</h1>
          {modeLabel && <span className="workspace-mode-pill">{modeLabel}</span>}
          {onToggleTheme && (
            <span className="workspace-theme-toggle">
              <IconButton
                label={theme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
                tooltip={theme === "dark" ? "浅色模式" : "深色模式"}
                icon={theme === "dark" ? <IconSun size={15} /> : <IconMoon size={15} />}
                tone="secondary"
                size="sm"
                shape="circle"
                requireTrusted
                onClick={onToggleTheme}
              />
            </span>
          )}
        </div>
        <div className="workspace-controls">
          {syncControls && <div className="workspace-control-group">{syncControls}</div>}
          <div className="workspace-control-group">{toolbar}</div>
        </div>
      </header>
      <div className={`workspace-status-bar workspace-status-${statusTone}`} data-empty={!status || undefined}>
        <p className="workspace-status" role="status">
          {status}
        </p>
      </div>
      <main className="library-grid">
        {catalog}
        {children}
      </main>
    </div>
  );
}
