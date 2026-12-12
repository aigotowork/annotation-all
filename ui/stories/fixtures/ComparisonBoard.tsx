import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import switchCss from "../../design-system/primitives/switch/styles.module.scss?inline";
import { AnnotationPopup, Switch } from "../../design-system";
import { ToolbarOverlay } from "../../overlay/toolbar/ToolbarOverlay";
import { useToolbar } from "./ToolbarHarness";
import "./comparison-board.css";

const defaults = { accent: "#60a5fa", surface: "#262626", radius: 10 };

function ShadowSwitch() {
  const host = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  useLayoutEffect(() => { setRoot(host.current!.shadowRoot ?? host.current!.attachShadow({ mode: "open" })); }, []);
  return <div ref={host} data-shadow-switch="">{root && createPortal(<><style>{switchCss}</style><Switch aria-label="Shadow checked switch" checked onChange={() => {}} /></>, root)}</div>;
}

function ToolbarSample({ paused = false }: { paused?: boolean }) {
  const { model, actions } = useToolbar({ paused, hasContent: false });
  return <div className="comparison-toolbar"><ToolbarOverlay model={model} actions={actions} /></div>;
}

export function ComparisonBoard() {
  const [tokens, setTokens] = useState(defaults);
  const [checked, setChecked] = useState(true);
  const [result, setResult] = useState("");
  const style = {
    "--ba-accent": tokens.accent,
    "--ba-surface": tokens.surface,
    "--ba-radius-md": `${tokens.radius}px`,
  } as CSSProperties;
  return <main className="comparison-board" style={style}>
    <header><h1>Annotation All · State & style board</h1><p>Local token experiments · reset restores canonical defaults</p></header>
    <form className="comparison-controls" onSubmit={event => event.preventDefault()}>
      <label>Accent<input aria-label="Accent token" value={tokens.accent} onChange={event => setTokens({ ...tokens, accent: event.target.value })} /></label>
      <label>Surface<input aria-label="Surface token" type="color" value={tokens.surface} onChange={event => setTokens({ ...tokens, surface: event.target.value })} /></label>
      <label>Panel radius <output>{tokens.radius}px</output><input aria-label="Panel radius token" type="range" min="0" max="24" value={tokens.radius} onChange={event => setTokens({ ...tokens, radius: Number(event.target.value) })} /></label>
      <button type="button" onClick={() => setTokens(defaults)}>Reset tokens</button>
    </form>
    <div className="comparison-grid">
      <section className="comparison-surface"><h2>Switch · off / on / disabled</h2><div className="comparison-switches">
        <label><Switch aria-label="Interactive switch" checked={checked} onChange={event => setChecked(event.target.checked)} />Interactive</label>
        <label><Switch aria-label="Off switch" checked={false} onChange={() => {}} />Off</label>
        <label><Switch aria-label="Disabled switch" checked disabled />Disabled</label>
      </div><p>ShadowRoot · inherited canonical accent</p><ShadowSwitch /><code>--ba-accent</code></section>
      <section className="comparison-surface"><h2>Surfaces & semantic tokens</h2><p className="comparison-accent">Accent · selected</p><p>Surface · panel radius</p><code>--ba-surface / --ba-radius-md</code></section>
      <section className="comparison-popup"><h2>Create · validation</h2><AnnotationPopup embedded element="OrderRow" accentColor={tokens.accent} onSubmit={setResult} onCancel={() => setResult("Cancelled")} /></section>
      <section className="comparison-popup"><h2>Edit · light</h2><AnnotationPopup embedded lightMode submitLabel="保存" element="OrderStatus" initialValue="状态需要与订单号对齐。" accentColor={tokens.accent} onSubmit={setResult} onCancel={() => setResult("Cancelled")} onDelete={() => setResult("Deleted")} /></section>
      <section className="comparison-wide"><h2>Toolbar · active</h2><ToolbarSample /></section>
      <section className="comparison-wide"><h2>Toolbar · paused / disabled modes</h2><ToolbarSample paused /></section>
    </div>
    <output aria-live="polite">{result}</output>
  </main>;
}
