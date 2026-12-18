import { useEffect, useRef } from "react";
import { ArrowLeft, Inbox, Link2, BookOpen, MessageSquareText, Moon, Sun } from "lucide-react";
import { Action } from "../../catalog.jsx";
import { IconButton } from "../../design-system/index.ts";

const navItems = [
  { id: "inbox", label: "反馈收件箱", icon: Inbox },
  { id: "routing", label: "应用与路由", icon: Link2 },
  { id: "guide", label: "接入与诊断", icon: BookOpen },
];

export function WorkspaceLayout({
  modeLabel,
  activeTab = "inbox",
  onSelectTab = /** @type {((tab: string) => void) | undefined} */ (undefined),
  showTabs = false,
  reviewBadge = 0,
  syncControls,
  toolbar,
  status,
  statusTone = "neutral",
  theme = "dark",
  onToggleTheme,
  catalog,
  children,
  reading = true,
  onBack = /** @type {(() => void) | undefined} */ (undefined),
  selection = "",
  selectionKey = "",
}) {
  const reader = useRef(null);
  useEffect(() => {
    if (reader.current) reader.current.scrollTop = 0;
  }, [selection, selectionKey, activeTab]);

  return (
    <div className="workspace-shell" data-reading={reading} data-theme={theme} data-tab={activeTab}>
      <header className="workspace-header">
        <div className="workspace-brand">
          <MessageSquareText size={22} aria-hidden="true" />
          <h1>Annotation All</h1>
          <span>{modeLabel}</span>
        </div>
        {showTabs && (
          <nav className="workspace-nav" aria-label="控制中心导航">
            {navItems.map(({ id, label, icon: Icon }) => (
              <Action
                key={id}
                className={`catalog-button workspace-nav-tab ${activeTab === id ? "workspace-nav-tab-active" : ""}`}
                aria-current={activeTab === id ? "page" : undefined}
                data-active={activeTab === id ? "true" : "false"}
                onClick={() => onSelectTab?.(id)}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{label}</span>
                {id === "inbox" && reviewBadge > 0 && (
                  <span className="workspace-nav-badge" aria-label={`${reviewBadge} 项待验收`}>{reviewBadge}</span>
                )}
              </Action>
            ))}
          </nav>
        )}
        <div className="workspace-controls">
          {syncControls}
          {toolbar}
          <IconButton
            label={theme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
            tooltip={theme === "dark" ? "浅色模式" : "深色模式"}
            tooltipSide="bottom"
            icon={theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            shape="rounded"
            requireTrusted
            onClick={onToggleTheme}
          />
        </div>
      </header>
      {activeTab === "inbox" ? (
        <main className="library-grid">
          {catalog}
          <p className={`workspace-status workspace-status-${statusTone}`} role="status">{status}</p>
          <div className="reading-pane">
            {reading && onBack && (
              <Action className="catalog-button mobile-back" onClick={onBack}>
                <ArrowLeft size={16} />收件箱
              </Action>
            )}
            <div className="reader" ref={reader}>
              {reading ? children : (
                <div className="reader-empty">
                  <Inbox size={38} />
                  <h2>尚未选择反馈</h2>
                </div>
              )}
            </div>
          </div>
        </main>
      ) : (
        <main className="console-main" ref={reader}>
          {status && <p className={`workspace-status workspace-status-${statusTone}`} role="status">{status}</p>}
          {children}
        </main>
      )}
    </div>
  );
}
