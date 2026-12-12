/** @aiPurpose Compose one annotation form for popup editing and compact saved-note previews. */
import { forwardRef, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { ActionDescriptor } from "../../contracts";
import type { AnnotationPopupCSSProps } from "./index";
import { IconCheck, IconClose, IconSendArrow, IconTrash, IconChevronRight } from "../../icons";
import { AdaptiveActionBar } from "../action-bar";
import { AnnotationText, focusAnnotationField } from "./editor-model";
import styles from "./styles.module.scss";

export type AnnotationEditorProps = Pick<AnnotationPopupCSSProps,
  "element" | "timestamp" | "selectedText" | "placeholder" | "initialValue" | "submitLabel" | "onSubmit" | "onCancel" | "onDelete" | "onOpenSource" | "allowEmpty" | "accentColor" | "computedStyles"
> & { disabled?: boolean; preview?: boolean; resetOnPreview?: boolean; variant?: "popup" | "card" };
export type AnnotationEditorHandle = { focus(): void };

function EditorExtra({ card, children }: { card: boolean; children: ReactNode }) {
  return <div className={card ? styles.sharedExtra : styles.transparentLayout}><div className={card ? styles.sharedExtraInner : styles.transparentLayout}>{children}</div></div>;
}

type ContextProps = { element: string; timestamp?: string; quote?: string; compact: boolean; expanded: boolean; region: string; computedStyles?: Record<string, string>; toggle(): void };
function AnnotationContext({ element, timestamp, quote, compact, expanded, region, computedStyles, toggle }: ContextProps) {
  const title = <span className={styles.element}>{element}{compact && quote && <span className={styles.previewExcerpt}> "{new AnnotationText(quote).excerpt(30)}"</span>}</span>;
  return <div className={styles.header} data-editor-heading>
    {computedStyles && Object.keys(computedStyles).length ? <button type="button" className={styles.headerToggle} aria-label={`${element}：计算样式`} aria-expanded={expanded} aria-controls={region} onClick={toggle}>
      <span className={`${styles.chevron} ${expanded ? styles.expanded : ""}`}><IconChevronRight size={14} /></span>{title}
    </button> : title}
    {timestamp && <span className={styles.timestamp}>{timestamp}</span>}
  </div>;
}

/** @aiPurpose Edit or preview a note without replacing its textarea during expansion. @aiUsage Supply draft values and domain-owned submit/cancel operations. */
export const AnnotationEditor = forwardRef<AnnotationEditorHandle, AnnotationEditorProps>(function AnnotationEditor(props, exposed) {
  const card = props.variant === "card";
  const initial = props.initialValue ?? "";
  const [value, setValue] = useState(initial);
  const [expanded, setExpanded] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const region = useId();
  const quoteId = useId();
  const text = new AnnotationText(value);
  const editing = Boolean(props.onDelete);
  const submitLabel = props.submitLabel ?? (editing ? "保存" : "添加");
  const enabled = !props.disabled && text.canSubmit(Boolean(props.allowEmpty));
  const focus = () => focusAnnotationField(field.current, card);
  useImperativeHandle(exposed, () => ({ focus }));

  useLayoutEffect(() => {
    if (props.preview && props.resetOnPreview !== false) {
      setValue(initial);
      setExpanded(false);
      field.current?.scrollTo(0, 0);
    }
  }, [props.preview, props.resetOnPreview, initial]);

  useLayoutEffect(() => {
    const root = container.current;
    const textarea = field.current;
    if (!card || !root || !textarea) return;
    const update = () => root.style.setProperty("--editor-field-height", `${textarea.offsetHeight}px`);
    update();
    const measure = root.ownerDocument.createElement("canvas").getContext("2d");
    if (measure) {
      measure.font = getComputedStyle(textarea).font;
      const measured = measure.measureText(new AnnotationText(initial).singleLine).width;
      const width = Math.min(200, Math.max(120, Math.ceil(measured) + 24));
      root.closest<HTMLElement>("[data-annotation-card]")?.style.setProperty("--preview-width", `${width}px`);
      root.querySelector("[data-shared-note]")?.toggleAttribute("data-truncated", measured > width - 24);
    }
    const observer = new ResizeObserver(update);
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [card, initial, props.element, props.selectedText]);

  const submit = () => { if (enabled) props.onSubmit(text.submission); };
  const actions: ActionDescriptor[] = [
    { id: "cancel", label: "取消", ariaLabel: "取消", tooltip: "取消 (Esc)", icon: <IconClose size={14} />, tone: "secondary", priority: "inline", disabled: props.disabled, onSelect: props.onCancel },
    { id: "submit", label: submitLabel, ariaLabel: submitLabel, tooltip: `${submitLabel} (Enter)`, icon: editing ? <IconCheck size={15} /> : <IconSendArrow size={16} />, tone: "primary", priority: "primary", disabled: !enabled, onSelect: submit },
  ];
  if (props.onDelete) actions.unshift({ id: "delete", label: "删除", ariaLabel: "删除批注", tooltip: "删除", icon: <IconTrash size={16} />, tone: "danger", priority: "danger", disabled: props.disabled, onSelect: props.onDelete });
  const accent = props.accentColor ? { "--ba-accent": props.accentColor, "--ba-action": props.accentColor } as CSSProperties : undefined;

  return <div ref={container} className={card ? styles.sharedForm : styles.transparentLayout} style={accent} data-annotation-editor data-preview={props.preview || undefined}>
    <AnnotationContext element={props.element} timestamp={props.timestamp} quote={props.selectedText} compact={card} expanded={expanded} region={region} computedStyles={props.computedStyles}
      toggle={() => { setExpanded(!expanded); if (expanded) queueMicrotask(focus); }} />
    {props.onOpenSource && <EditorExtra card={card}><button type="button" className={styles.sourceAction} onClick={props.onOpenSource}>在编辑器中打开</button></EditorExtra>}
    {props.computedStyles && Object.keys(props.computedStyles).length > 0 && <div id={region} role="region" aria-label={`${props.element} 的计算样式`} aria-hidden={!expanded} className={`${styles.stylesWrapper} ${expanded ? styles.expanded : ""}`}>
      <div className={styles.stylesInner}><div className={styles.stylesBlock}>
        {Object.entries(props.computedStyles).map(([property, propertyValue]) => <div className={styles.styleLine} key={property}>
          <span className={styles.styleProperty}>{property.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}</span>: <span className={styles.styleValue}>{propertyValue}</span>;
        </div>)}
      </div></div>
    </div>}
    {props.selectedText && <EditorExtra card={card}><div className={styles.quote} id={quoteId}>“{new AnnotationText(props.selectedText).excerpt(80)}”</div></EditorExtra>}
    <div data-shared-note className={card ? styles.sharedNote : styles.transparentLayout}>
      <div className={card ? styles.sharedNoteContent : styles.transparentLayout}>
        <textarea ref={field} className={styles.textarea} rows={2} placeholder={props.placeholder ?? "需要修改什么？"}
          aria-label={`${editing ? "编辑" : "添加"}批注：${props.element}`} aria-describedby={props.selectedText ? quoteId : undefined}
          aria-keyshortcuts="Enter Escape" readOnly={props.preview} aria-hidden={props.preview} tabIndex={props.preview ? -1 : undefined}
          disabled={props.disabled} value={props.preview ? text.singleLine : value} onChange={event => setValue(event.target.value)}
          onKeyDown={event => {
            event.stopPropagation();
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submit(); }
            if (event.key === "Escape") props.onCancel();
          }} />
      </div>
    </div>
    <div data-editor-actions className={card ? styles.sharedActions : styles.transparentLayout}><div className={styles.actions}>
      <AdaptiveActionBar actions={actions} density="compact" leadingDanger ariaLabel="批注操作" />
    </div></div>
  </div>;
});
