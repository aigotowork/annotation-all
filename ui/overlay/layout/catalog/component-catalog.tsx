/** @aiPurpose Compose the layout catalog, scope navigation and draft actions. */
import { useMemo, useState, type MouseEvent, type ReactNode, type Ref } from "react";
import { AdaptiveActionBar, FloatingCard, IconButton, IconChevronRight, IconRegionCapture, IconTrashAlt, usePanelPresence, type ActionDescriptor } from "../../../design-system";
import { COMPONENT_MAP, COMPONENT_REGISTRY } from "../types";
import { Wireframe } from "../preview/wireframe";
import styles from "../styles.module.scss";

const categories: Record<string, string> = { Layout: "布局", Content: "内容", Controls: "控件", Elements: "元素", Blocks: "区块" };
type CatalogSelection = {
  activeType: string | null;
  onSelect(type: string): void;
  onDragStart(type: string, event: MouseEvent): void;
};

/** @aiPurpose Show every supported component grouped by domain category. @aiUsage Supply controlled selection and optional palette drag handling. */
export function ComponentGrid({ activeType, onSelect, onDragStart, scrollRef, blankCanvas }: CatalogSelection & { scrollRef?: Ref<HTMLDivElement>; blankCanvas?: boolean; fadeClass?: string }) {
  return <div ref={scrollRef} className={styles.placeScroll}>
    {COMPONENT_REGISTRY.map(category => <section className={styles.paletteSection} key={category.section}>
      <div className={styles.paletteSectionTitle}>{categories[category.section] ?? category.section}</div>
      {category.items.map(component => <button key={component.type} type="button"
        className={[styles.paletteItem, activeType === component.type && styles.active, blankCanvas && styles.wireframe].filter(Boolean).join(" ")}
        aria-pressed={activeType === component.type} onClick={() => onSelect(component.type)}
        onMouseDown={event => { if (event.button === 0) onDragStart(component.type, event); }}>
        <span className={styles.paletteItemIcon} aria-hidden="true"><Wireframe type={component.type} width={20} height={16} /></span>
        <span className={styles.paletteItemLabel}>{component.label}</span>
      </button>)}
    </section>)}
  </div>;
}

type ComponentCatalogProps = CatalogSelection & {
  isDarkMode: boolean; visible: boolean; deemphasized?: boolean; onExited?: () => void;
  navigation?: ReactNode; sectionCount: number; placementCount: number;
  onPick(): void; onClearPlacements(): void; blankCanvas: boolean; onBlankCanvasChange(value: boolean): void;
};

/** @aiPurpose Keep component selection and canvas actions beside the current scope. @aiUsage Mount alongside LayoutCanvas and supply draft-owned operations. */
export function ComponentCatalog(props: ComponentCatalogProps) {
  const { ref, mounted } = usePanelPresence(props.visible, { onExited: props.onExited });
  const [expanded, setExpanded] = useState(true);
  const showCatalog = expanded && !props.deemphasized;
  const count = props.sectionCount + props.placementCount;
  const activeLabel = props.activeType && (COMPONENT_MAP[props.activeType]?.label ?? props.activeType);
  const actions = useMemo<ActionDescriptor[]>(() => [{
    id: "clear-layout", label: "清空布局", ariaLabel: "清空全部布局区块", icon: <IconTrashAlt size={14} />,
    tone: "danger", priority: "overflow", onSelect: props.onClearPlacements,
  }], [props.onClearPlacements]);
  if (!mounted) return null;
  return <FloatingCard ref={node => { ref.current = node; node?.toggleAttribute("inert", !props.visible); }}
    theme={props.isDarkMode ? "dark" : "light"} padding="compact" elevation="panel"
    className={`${styles.palette} ${props.deemphasized ? styles.deemphasized : ""}`} role="region" aria-label="布局面板"
    aria-hidden={!props.visible} data-feedback-toolbar data-ba-layout-palette onClick={event => event.stopPropagation()} onMouseDown={event => event.stopPropagation()}>
    <div className={styles.paletteHeader}>
      <span className={styles.paletteHeaderTitle}>{props.blankCanvas ? "线框模式" : "布局模式"}</span>
      <IconButton label="选取页面元素" tooltip="选取页面元素" icon={<IconRegionCapture size={14} />} tone="secondary" size="sm" shape="rounded" onClick={props.onPick} />
    </div>
    <div className={styles.modeSegment} role="group" aria-label="画布模式">
      {[{ wireframe: false, label: "页面" }, { wireframe: true, label: "线框" }].map(mode => <button key={mode.label} type="button" className={styles.modeOption}
        aria-pressed={props.blankCanvas === mode.wireframe} onClick={() => props.onBlankCanvasChange(mode.wireframe)}>{mode.label}</button>)}
    </div>
    {props.navigation}
    <button className={styles.catalogToggle} type="button" aria-expanded={showCatalog} onClick={() => setExpanded(value => !value)}>
      <span className={styles.catalogToggleLeft}><span>添加组件</span>{activeLabel && <span className={styles.catalogActiveTag}>{activeLabel}</span>}</span>
      <span className={`${styles.catalogChevron} ${showCatalog ? styles.catalogChevronOpen : ""}`} aria-hidden="true"><IconChevronRight size={14} /></span>
    </button>
    {showCatalog && <ComponentGrid activeType={props.activeType} onSelect={props.onSelect} onDragStart={props.onDragStart} blankCanvas={props.blankCanvas} />}
    {count > 0 && <div className={styles.paletteFooterWrap}><div className={styles.paletteFooterInner}><div className={styles.paletteFooterInnerContent}><div className={styles.paletteFooter}>
      <span className={styles.paletteFooterCount} aria-live="polite">{count} {props.blankCanvas ? "个区块" : "处变更"}</span>
      <AdaptiveActionBar actions={actions} density="compact" maxInline={0} overflowLabel="更多布局操作" ariaLabel="布局操作" />
    </div></div></div></div>}
  </FloatingCard>;
}
