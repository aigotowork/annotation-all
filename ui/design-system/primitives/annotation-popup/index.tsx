/** @aiPurpose Own the popup lifecycle around the shared annotation editor. */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties } from "react";
import { resolveThemeMode, type ThemeMode } from "../../contracts";
import { useExitCompletion } from "../../motion/presence";
import { originalSetTimeout } from "../../motion/page-motion";
import { useEnsureStyles } from "../../styles/install";
import { AnnotationEditor, type AnnotationEditorHandle } from "./annotation-editor";
import styles, { css } from "./styles.module.scss";

export interface AnnotationPopupCSSProps {
  element: string;
  timestamp?: string;
  selectedText?: string;
  placeholder?: string;
  initialValue?: string;
  submitLabel?: string;
  onSubmit(text: string): void;
  onCancel(): void;
  onDelete?(): void;
  onOpenSource?(): void;
  allowEmpty?: boolean;
  style?: CSSProperties;
  accentColor?: string;
  isExiting?: boolean;
  onExitComplete?(): void;
  theme?: ThemeMode;
  lightMode?: boolean;
  computedStyles?: Record<string, string>;
}
export interface AnnotationPopupCSSHandle { shake(): void }

/** @aiPurpose Display an anchored annotation editor with controlled or local dismissal. @aiUsage Keep mounted through an external exit and supply onExitComplete to release it. */
export const AnnotationPopup = forwardRef<AnnotationPopupCSSHandle, AnnotationPopupCSSProps & { embedded?: boolean }>(function AnnotationPopup(props, handle) {
  const { embedded = false, isExiting = false, onExitComplete, onCancel, style, theme, lightMode, ...editorProps } = props;
  const [entered, setEntered] = useState(embedded);
  const [dismissed, dismiss] = useState(false);
  const [shaking, shake] = useState(false);
  const element = useRef<HTMLDivElement>(null);
  const editor = useRef<AnnotationEditorHandle>(null);
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const install = useEnsureStyles("annotation-popup", css);
  const exiting = isExiting || dismissed;

  useEffect(() => {
    const timer = originalSetTimeout(() => setEntered(true), 0);
    return () => { clearTimeout(timer); clearTimeout(shakeTimer.current); };
  }, []);
  useEffect(() => {
    if (embedded || exiting) return;
    const timer = originalSetTimeout(() => editor.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [embedded, exiting]);
  useExitCompletion(element, exiting, () => { if (isExiting) onExitComplete?.(); else onCancel(); });
  useImperativeHandle(handle, () => ({ shake() {
    clearTimeout(shakeTimer.current);
    shake(true);
    shakeTimer.current = originalSetTimeout(() => { shake(false); editor.current?.focus(); }, 250);
  } }));
  const cancel = () => { if (onExitComplete) onCancel(); else dismiss(true); };
  const className = [styles.popup, exiting ? styles.exit : entered ? styles.entered : styles.enter, shaking && styles.shake].filter(Boolean).join(" ");
  const appearance = props.accentColor ? { ...style, "--ba-accent": props.accentColor, "--ba-action": props.accentColor } as CSSProperties : style;

  return <div ref={node => { element.current = node; install(node); }} className={className} style={appearance}
    data-theme={resolveThemeMode(theme, lightMode)} data-annotation-popup={embedded ? undefined : ""}
    role={embedded ? undefined : "dialog"} aria-label={embedded ? undefined : `批注：${props.element}`}
    onClick={event => event.stopPropagation()} onKeyDownCapture={event => {
      if (event.key === "Escape" && !event.nativeEvent.isComposing) { event.preventDefault(); event.stopPropagation(); cancel(); }
    }}>
    <AnnotationEditor {...editorProps} ref={editor} onCancel={cancel} disabled={exiting} />
  </div>;
});

export const AnnotationPopupCSS = AnnotationPopup;
export default AnnotationPopup;
