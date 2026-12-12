import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from "react";
import {
  designSystemCss,
  IconPausePlayAnimated,
  IconLayout,
  IconEdit,
  IconEyeAnimated,
  IconCopyAnimated,
  IconSendArrow,
  IconTrash,
  IconGear,
  IconFinishSave,
  IconLibrary,
  IconBrush,
  IconWireframe,
  IconUndoStroke,
  IconChevronRight,
  IconLauncher,
  IconRegionCapture,
  IconCameraCapture,
  IconMoreHorizontal,
  IconClose,
  IconSelectPointer,
} from "../../design-system";
import { ComponentStructureButton } from "./component-structure-button";
import { SettingsPanel } from "./settings-panel";
import type { ToolbarActions, ToolbarViewModel } from "./types";
import styles, { css } from "./styles.module.scss";
import { css as settingsCss } from "./settings-panel/styles.module.scss";
import { css as checkboxCss } from "./settings-panel/checkbox-field.module.scss";

export const toolbarOverlayCss = [designSystemCss, css, settingsCss, checkboxCss].join("\n");

function Control({
  label,
  tooltip,
  control,
  children,
  onClick,
  active,
  disabled,
  wireframe,
  tone,
  className,
}: {
  label: string;
  tooltip?: string;
  control: string;
  children: ReactNode;
  onClick(): void;
  active?: boolean;
  disabled?: boolean;
  wireframe?: boolean;
  tone?: "primary" | "danger";
  className?: string;
}) {
  return (
    <div className={styles.buttonWrapper}>
      <button
        type="button"
        className={[styles.controlButton, className].filter(Boolean).join(" ")}
        aria-label={label}
        data-ba-control={control}
        aria-pressed={active}
        data-active={active || undefined}
        data-wireframe={wireframe || undefined}
        data-primary={tone === "primary" || undefined}
        data-danger={tone === "danger" || undefined}
        disabled={disabled}
        onClick={onClick}
      >
        {children}
      </button>
      <span className={styles.buttonTooltip} role="tooltip">
        {tooltip ?? label}
      </span>
    </div>
  );
}

function useCompactViewport(breakpoint = 520) {
  const [compact, setCompact] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(`(max-width: ${breakpoint}px)`).matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(`(max-width: ${breakpoint}px)`);
    const update = () => setCompact(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, [breakpoint]);

  return compact;
}

export function ToolbarOverlay({ model, actions }: { model: ToolbarViewModel; actions: ToolbarActions }) {
  const drag = useRef<{ x: number; y: number; left: number; top: number; width: number; height: number } | null>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const compact = useCompactViewport(520);

  useEffect(() => {
    if (!moreOpen) return;
    const node = moreRef.current;
    const doc = node?.ownerDocument ?? document;

    const handlePointerDown = (event: globalThis.PointerEvent) => {
      const path = typeof event.composedPath === "function" ? event.composedPath() : [];
      if (node && (path.includes(node) || node.contains(event.target as Node))) return;
      setMoreOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setMoreOpen(false);
      }
    };

    doc.addEventListener("pointerdown", handlePointerDown, true);
    doc.addEventListener("keydown", handleKeyDown, true);
    return () => {
      doc.removeEventListener("pointerdown", handlePointerDown, true);
      doc.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [moreOpen]);

  useEffect(() => {
    if (!model.expanded && moreOpen) setMoreOpen(false);
  }, [model.expanded, moreOpen]);

  function beginDrag(event: PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (
      event.button !== 0 ||
      target.closest("button, input, label, [role=menu], [data-ba-settings-panel]")
    ) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const start = drag.current;
    const view = event.currentTarget.ownerDocument.defaultView!;
    actions.onMove({
      x: Math.max(8, Math.min(view.innerWidth - start.width - 8, start.left + event.clientX - start.x)),
      y: Math.max(8, Math.min(view.innerHeight - start.height - 8, start.top + event.clientY - start.y)),
    });
  }

  const unavailable = !model.canUseModes;
  const layoutTooltip = model.wireframe
      ? "布局编辑（线框模式）"
      : "布局编辑";
  const drawingTooltip = "画笔";
  const clearTooltip = model.canClear ? "清除全部标注" : "清除全部标注（暂无内容）";

  return (
    <div
      className={`${styles.toolbarContainer} ${styles.chrome} ${
        model.expanded ? styles.expanded : styles.collapsed
      }`}
      role="group"
      aria-label="页面标注"
      hidden={!model.visible}
      inert={model.inert || undefined}
      data-theme={model.darkMode ? "dark" : "light"}
      data-ba-toolbar=""
      data-paused={model.paused || undefined}
      data-compact={compact || undefined}
      style={
        model.position
          ? { left: model.position.x, top: model.position.y, right: "auto", bottom: "auto" }
          : undefined
      }
      onPointerDown={beginDrag}
      onPointerMove={move}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      {model.expanded && (
        <div className={`${styles.controlsContent} ${styles.visible}`}>
          <span className={styles.dragGrip} role="img" aria-label="移动标注工具栏">
            ⠿
          </span>

          {model.rootId && (
            <button
              type="button"
              className={styles.draftIdentity}
              aria-label={`查看全部页面批注 #${model.rootId} · ${model.pageCount ?? 0} 页`}
              onClick={actions.onOpenDraft}
            >
              #{model.rootId} · {model.pageCount ?? 0} 页
            </button>
          )}

          {/* Session & Capture group */}
          <div className={styles.toolGroup}>
            <Control
              label={model.paused ? "已暂停，点击继续" : "正在批注，点击暂停"}
              tooltip={model.paused ? "继续批注" : "暂停批注"}
              control="pause"
              className={model.paused ? styles.resumeButton : undefined}
              onClick={actions.onTogglePause}
            >
              <IconPausePlayAnimated isPaused={model.paused} size={20} />
            </Control>

            <Control label="标注工具" control="modes" active={model.modePanelOpen} onClick={actions.onToggleModePanel}>
              <IconEdit size={18} />
            </Control>
            <Control label="点选网页" control="selection" active={model.mode === "selection" && !model.paused} onClick={actions.onSelectMode}>
              <IconSelectPointer size={20} />
            </Control>

            {(model.paused || model.mode !== "selection") && (
              <Control
                label="完成并保存批注"
                control="finish"
                tone="primary"
                onClick={actions.onFinish}
              >
                <IconFinishSave size={20} />
              </Control>
            )}

            <Control label="选区截图" control="region" onClick={actions.onBeginRegion}>
              <IconRegionCapture size={20} />
            </Control>
            {!compact && <Control label="可见区域截图" control="capture" onClick={actions.onCaptureVisible ?? (() => {})}><IconCameraCapture size={20} /></Control>}
          </div>

          {model.modePanelOpen && (
            <div className={styles.modePanel} role="group" aria-label="标注工具">
              <ComponentStructureButton active={model.mode === "structure"} disabled={unavailable} onClick={actions.onToggleStructure} />
              <Control label="布局编辑" tooltip={layoutTooltip} control="layout" active={model.mode === "layout"} wireframe={model.wireframe} disabled={unavailable} onClick={actions.onToggleLayout}>
                <IconLayout size={20} />
              </Control>
              <Control label="画笔" tooltip={drawingTooltip} control="drawing" active={model.mode === "drawing"} disabled={unavailable} onClick={actions.onToggleDrawing}>
                <IconBrush size={18} />
              </Control>
              {model.mode === "drawing" && <Control label="撤销笔迹" control="undo" onClick={actions.onUndoInk}><IconUndoStroke size={18} /></Control>}
              {model.mode === "layout" && <Control label="线框模式" control="wireframe" active={model.wireframe} onClick={actions.onToggleWireframe}><IconWireframe size={18} /></Control>}
              <Control label="关闭工具面板" control="close-mode" onClick={actions.onToggleModePanel}><IconClose size={18} /></Control>
            </div>
          )}

          {(!compact || model.hasContent) && <span className={styles.divider} role="separator" />}
          {(!compact || model.hasContent) && <div className={styles.toolGroup}>
            {!compact && (
              <Control
                label={model.markersVisible ? "隐藏标记" : "显示标记"}
                control="markers"
                active={!model.markersVisible}
                onClick={actions.onToggleMarkers}
              >
                <IconEyeAnimated isOpen={model.markersVisible} size={20} />
              </Control>
            )}
            {model.hasContent && (
              <>
                {!compact && (
                  <Control label="复制反馈" control="copy" onClick={actions.onCopy}>
                    <IconCopyAnimated copied={model.copied} size={20} />
                  </Control>
                )}
                <Control
                  label="发送反馈"
                  control="send"
                  tone="primary"
                  onClick={actions.onOpenSend}
                >
                  <IconSendArrow size={18} />
                </Control>
              </>
            )}
          </div>}

          <span className={styles.divider} role="separator" />

          {/* Utility & Isolated Danger group */}
          <div className={styles.toolGroup}>
            {!compact && model.canOpenLibrary && (
              <Control label="打开素材库" control="library" onClick={actions.onOpenLibrary}>
                <IconLibrary size={20} />
              </Control>
            )}
            <Control
              label="设置"
              control="settings"
              active={model.settingsOpen}
              onClick={actions.onToggleSettings}
            >
              <IconGear size={20} />
            </Control>

            {compact ? (
              <div className={styles.overflowWrap} ref={moreRef}>
                <Control
                  label="更多操作"
                  control="more"
                  active={moreOpen}
                  onClick={() => setMoreOpen((prev) => !prev)}
                >
                  <IconMoreHorizontal size={18} />
                </Control>
                {moreOpen && (
                  <div className={styles.overflowMenu} role="menu" aria-label="更多操作">
                    {!model.paused && (
                      <button
                        type="button"
                        role="menuitem"
                        className={styles.overflowItem}
                        onClick={() => {
                          setMoreOpen(false);
                          actions.onCaptureVisible?.();
                        }}
                      >
                        <IconCameraCapture size={16} />
                        <span>可见区域截图</span>
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.overflowItem}
                      onClick={() => {
                        setMoreOpen(false);
                        actions.onToggleMarkers();
                      }}
                    >
                      <IconEyeAnimated isOpen={model.markersVisible} size={16} />
                      <span>{model.markersVisible ? "隐藏标记" : "显示标记"}</span>
                    </button>
                    {model.hasContent && (
                      <button
                        type="button"
                        role="menuitem"
                        className={styles.overflowItem}
                        onClick={() => {
                          setMoreOpen(false);
                          actions.onCopy();
                        }}
                      >
                        <IconCopyAnimated copied={model.copied} size={16} />
                        <span>复制反馈</span>
                      </button>
                    )}
                    {model.canOpenLibrary && (
                      <button
                        type="button"
                        role="menuitem"
                        className={styles.overflowItem}
                        onClick={() => {
                          setMoreOpen(false);
                          actions.onOpenLibrary();
                        }}
                      >
                        <IconLibrary size={16} />
                        <span>打开素材库</span>
                      </button>
                    )}
                    <div className={styles.overflowDivider} role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!model.canClear}
                      className={`${styles.overflowItem} ${styles.overflowItemDanger}`}
                      onClick={() => {
                        setMoreOpen(false);
                        actions.onClear();
                      }}
                    >
                      <IconTrash size={16} />
                      <span>清除全部标注</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Control
                label="清除全部标注"
                tooltip={clearTooltip}
                control="clear"
                tone="danger"
                disabled={!model.canClear}
                onClick={actions.onClear}
              >
                <IconTrash size={18} />
              </Control>
            )}
          </div>
        </div>
      )}

      <div className={`${styles.buttonWrapper} ${styles.toggleWrapper}`}>
        <button
          type="button"
          className={`${styles.toggleContent} ${model.expanded ? styles.expandedToggle : ""}`}
          aria-label={
            model.expanded
              ? "收起工具栏"
              : `展开工具栏${model.annotationCount > 0 ? ` ${model.annotationCount} 条批注` : ""}`
          }
          data-ba-control="toggle"
          aria-expanded={model.expanded}
          onClick={actions.onToggleExpanded}
        >
          <span className={styles.toggleIcon}>
            {model.expanded ? <IconChevronRight size={22} /> : <IconLauncher />}
            {!model.expanded && model.annotationCount > 0 && (
              <span className={styles.badge}>{model.annotationCount}</span>
            )}
          </span>
        </button>
        <span className={styles.buttonTooltip} role="tooltip">
          {model.expanded ? "收起工具栏" : "展开工具栏"}
        </span>
      </div>

      <SettingsPanel model={model} actions={actions} />
    </div>
  );
}
