globalThis.annotationOverlayStyles = `
  :host {
    all:initial !important; position:fixed !important; inset:0 !important;
    z-index:2147483647 !important; pointer-events:none !important;
    font:13px/1.5 system-ui,sans-serif !important; color:#171717 !important;
    --blue:#268ef5; --outline:#1675ff; --muted:#666; --line:#ededed; --paper:#fff;
    --surface:#f6f6f6; --dark:#2b2b2b; --gap:8px; --inset:12px;
    --shadow:0 1px 3px #0002,0 0 0 1px #0001;
  }
  :host([data-annotation-hit-test]) { display:none !important }
  [hidden] { display:none !important }
  .page-ink { position:fixed; inset:0; width:100%; height:100%; pointer-events:none }
  .page-ink.drawing { pointer-events:auto; cursor:crosshair; touch-action:none }
  * { box-sizing:border-box }
  button { font:inherit; cursor:pointer; border:0; background:transparent; color:inherit; padding:0 }
  button svg { display:block; width:16px; height:16px; fill:none; stroke:currentColor; stroke-linejoin:round; stroke-linecap:round }
  button:disabled { opacity:.35; cursor:default }
  button:focus-visible, a:focus-visible { outline:2px solid var(--outline); outline-offset:2px }
  .editor,.hint,.screenshot-gallery { position:fixed; pointer-events:auto }
  .tool, .icon, .drag-handle { display:grid; place-items:center; flex:0 0 auto; width:30px; height:30px; border-radius:8px }
  .tool:not(:disabled):hover { background:#ffffff20 }
  .tool[aria-pressed="true"] { background:#ffffff2b }
  .action { padding:0 10px; height:29px; border-radius:10px; background:#125ab0; color:white; }
  .drag-handle { cursor:grab; touch-action:none; color:inherit }
  .drag-handle:active { cursor:grabbing }
  .editor {
    background:var(--paper); border:1px solid var(--line); border-radius:22px;
    width:min(346px, calc(100% - 24px)); box-shadow:var(--shadow); overflow:hidden; z-index:3;
    max-height:calc(100dvh - 24px); display:flex; flex-direction:column;
  }
  .editor.compact { width:min(306px, calc(100% - 24px)); border-radius:24px }
  .editor-top { display:flex; align-items:flex-start; gap:var(--gap); padding:8px 10px }
  .icon { border-radius:50%; background:var(--surface); color:#494949 }
  .icon:hover { background:#ebebeb }
  .editor textarea {
    flex:1; min-width:0; min-height:28px; resize:none; border:0; outline:0;
    padding:4px 0; font:inherit; color:inherit; background:transparent;
  }
  .editor textarea::placeholder { color:#777 }
  .element-bar,.editor-footer {
    display:flex; align-items:center; justify-content:space-between; gap:var(--gap); padding:3px 10px;
  }
  .element-bar { background:#f3f3f3; color:var(--muted); font:12px ui-monospace,monospace }
  .editor .editor-grip { position:absolute; left:3px; top:4px; width:17px; height:22px; color:var(--muted) }
  .editor .resize-handle { position:absolute; bottom:1px; right:1px; display:grid; place-items:center;
    width:19px; height:19px; cursor:nwse-resize; touch-action:none; }
  .resize-handle::before { content:""; width:8px; height:8px; border-right:2px solid #888; border-bottom:2px solid #888; }
  .editor .editor-top { padding-left:23px }
  .editor .editor-footer,.editor .composer-tools { padding-right:23px }
  .editor .properties { flex:1 1 auto }
  .properties { min-height:0; overflow:auto; overscroll-behavior:contain }
  .properties { padding:0 14px; max-height:224px }
  .property {
    display:grid; grid-template-columns:minmax(0,1fr) 24px minmax(86px,48%);
    gap:4px; align-items:center; min-height:39px; color:var(--muted); border-bottom:1px solid var(--line)
  }
  .field { display:flex; align-items:center; min-width:0; border:1px solid #dadada; border-radius:11px; padding:0 8px; gap:6px }
  .field:focus-within { outline:2px solid var(--outline); outline-offset:-1px }
  .field input { width:100%; min-width:0; padding:5px 0; border:0; background:none; outline:0; font:12px ui-monospace,monospace; color:#222 }
  .field input[type=color] { width:20px; flex:0 0 20px; height:20px; padding:0; cursor:pointer }
  .field input[aria-invalid="true"] { color:#b02222 }
  .reset,.quiet { border-radius:8px; padding:3px 6px; color:var(--muted) }
  .reset:hover,.quiet:hover { background:var(--surface) }
  .editor-footer { border-top:1px solid var(--line); justify-content:flex-end; min-height:44px }
  .editor-footer .quiet:first-child { margin-right:auto }
  .confirm { background:#151515; color:white }
  .confirm:hover { background:#303030 }
  .hint { z-index:2; pointer-events:none; border:1px solid var(--line); background:var(--paper);
    box-shadow:var(--shadow); border-radius:12px; padding:6px 10px; white-space:pre-line; font:12px/1.5 ui-monospace,monospace }
  .outline { position:fixed; border:2px solid var(--outline); background:#268ef50b; pointer-events:none; border-radius:3px }
  .react-status { padding:4px 8px; color:var(--muted); font-size:11px; overflow-wrap:anywhere; }
  .marker {
    position:fixed; transform:translate(-50%,-50%); min-width:26px; height:26px; padding:0 7px;
    display:grid; place-items:center; border:1.5px solid white; line-height:1;
    border-radius:999px; background:var(--blue); color:white; font-size:12px; font-weight:700;
  }
  .marker { pointer-events:auto }
  .picking { position:fixed; inset:0; pointer-events:auto;
    cursor:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24'%3E%3Cpath fill='%23268ef5' stroke='white' stroke-width='1.5' d='M2 13A10 10 0 1 1 12 23H4Q2 23 2 21Z'/%3E%3C/svg%3E") 2 22, crosshair;
  }
  .notice { position:fixed; pointer-events:none; z-index:5; background:var(--dark); color:white;
    padding:5px 10px; border-radius:9px; max-width:calc(100% - 24px); box-shadow:var(--shadow) }
`;

globalThis.annotationOverlayStyles += `
  .image-review {
    position:fixed; inset:0; display:grid; grid-template-rows:minmax(0,1fr) auto auto;
    justify-items:center; gap:var(--gap); z-index:10; pointer-events:auto;
    padding:var(--inset); background:#edeff0f2; color:#171717;
  }
  .image-stage { width:100%; height:100%; overflow:auto; overscroll-behavior:contain }
  .image-board {
    display:flex; min-width:100%; min-height:100%; width:max-content; height:max-content;
    padding:12px; background:#edeff0;
  }
  .image-picture { position:relative; margin:auto; flex:none; width:0; background:var(--paper); box-shadow:0 1px 8px #0002 }
  .image-zoom {
    position:absolute; top:18px; right:22px; z-index:1; display:flex; align-items:center;
    padding:2px; border:1px solid var(--line); border-radius:10px; background:var(--paper); box-shadow:var(--shadow);
  }
  .image-zoom-value { min-width:52px; font-size:12px; font-variant-numeric:tabular-nums }
  .image-base { display:block; width:100%; height:auto }
  .image-ink { position:absolute; inset:0; width:100%; height:100%; touch-action:none }
  .image-ink:not([data-tool="pointer"]) { cursor:crosshair }
  .image-controls,.image-options,.image-text-form {
    display:flex; align-items:center; justify-content:center; gap:4px; padding:5px;
    border-radius:12px; background:var(--dark); color:white; box-shadow:0 3px 9px #0002;
  }
  .image-controls { position:relative; flex-wrap:wrap }
  .image-options {
    position:absolute; bottom:calc(100% + 5px); z-index:2;
    flex-wrap:wrap; width:max-content; max-width:min(420px, calc(100vw - 24px)); background:#fff; color:#171717;
  }
  .image-tool { display:grid; place-items:center; min-width:30px; height:30px; border-radius:8px; font-size:16px }
  .image-tool:not(:disabled):hover,.image-tool[aria-pressed="true"] { background:#8883 }
  .image-options .image-tool { font-size:13px; padding:0 7px }
  .image-swatch::before { content:""; width:18px; height:18px; background:var(--swatch); border-radius:50%; box-shadow:0 0 0 1px #0002 }
  .image-swatch[aria-pressed="true"]::before { outline:2px solid #247cf1; outline-offset:2px }
  .image-options input[type=color] { width:30px; height:26px; border:0; background:transparent }
  .image-composer {
    width:min(738px, 100%); display:flex; flex-direction:column; gap:6px;
    padding:10px 12px; background:#fff; border:1px solid var(--line); border-radius:22px; box-shadow:var(--shadow);
  }
  .image-description,.image-text-form textarea {
    border:0; width:100%; min-width:0; resize:vertical; padding:5px 4px; font:inherit; color:#181818;
    min-height:48px; max-height:115px; border-radius:7px;
  }
  .image-description:focus-visible,.image-text-form textarea:focus-visible { outline:2px solid var(--outline) }
  .image-actions,.image-files { display:flex; align-items:center; gap:var(--gap); flex-wrap:wrap }
  .image-actions { justify-content:space-between }
  .image-file { display:flex; align-items:center; gap:4px; padding:2px 2px 2px 8px; border:1px solid var(--line); border-radius:8px; min-width:0; max-width:100% }
  .image-file span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
  .image-message { flex:1; color:var(--muted); font-size:12px }
  .image-finish { background:#151515; color:#fff; border-radius:50%; }
  .image-text-form { position:absolute; width:min(220px, 100%); background:#fff; color:#151515; }
  @media (max-height:480px) {
    .image-composer { padding:5px 9px }
    .image-description { min-height:32px; height:32px; }
  }
`;

globalThis.annotationOverlayStyles += `
  .image-ink[data-tool="pointer"] { cursor:grab }
  .image-ink[data-dragging] { cursor:grabbing }
  .image-controls [aria-label="添加定位评论"] { color:#c9a1ff }
  .image-pins { max-height:94px; overflow:auto }
  .image-pins:empty { display:none }
  .image-pin-row { display:flex; align-items:center; gap:6px; }
  .image-pin-row > button:first-child { display:flex; flex:1; min-width:0; justify-content:flex-start; gap:7px; font-size:13px }
  .image-pin-id { flex:none; border-radius:999px; padding:0 5px; color:white; background:#7b38c7; font:600 11px/18px system-ui,sans-serif }
  .image-pin-comment { overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
`;

globalThis.annotationOverlayStyles += `
  .marker { cursor:grab; touch-action:none }
  .marker:active { cursor:grabbing }
  .draft-marker { pointer-events:none; cursor:default; background:#268ef5; }
  .editor-top { align-items:flex-start; padding:7px 8px 3px; }
  .editor textarea { field-sizing:content; min-height:27px; max-height:144px; overflow-y:auto; }
  .composer-tools { display:flex; align-items:center; gap:3px; padding:1px 8px 6px; }
  .composer-tool,.resource-remove {
    display:grid; place-items:center; flex:none; width:26px; height:26px; border-radius:7px; color:#585858;
  }
  .composer-tool:hover,.resource-remove:hover { background:var(--surface); color:#171717 }
  .composer-tool:last-of-type { margin-left:auto }
  .resource-cards {
    display:flex; align-items:stretch; gap:6px; padding:3px 8px; overflow-x:auto; flex:none;
    scrollbar-width:thin;
  }
  .resource-card {
    position:relative; width:88px; flex:0 0 88px; border:1px solid var(--line);
    border-radius:9px; overflow:hidden; background:var(--paper);
  }
  .resource-content { display:grid; grid-template-columns:auto minmax(0,1fr); gap:2px; width:100%; text-align:left; padding:2px }
  .resource-content:hover { background:var(--surface) }
  .resource-content:focus-visible { outline-offset:-2px }
  .resource-type,.resource-thumbnail {
    grid-column:1 / -1; display:grid; place-items:center; width:100%; height:40px; border-radius:5px;
    background:var(--surface); font:12px ui-monospace,monospace;
  }
  .resource-type { padding:4px; text-align:center; overflow:hidden; overflow-wrap:anywhere }
  .resource-thumbnail { height:58px; object-fit:contain }
  .resource-ref { font:600 10px/17px ui-monospace,monospace; color:#155db4; white-space:nowrap }
  .resource-name { display:block; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:10px; line-height:17px }
  .resource-remove {
    position:absolute; top:4px; right:4px; width:19px; height:19px; background:var(--paper); box-shadow:var(--shadow);
  }
  .resource-remove svg { width:12px; height:12px }
`;

globalThis.annotationOverlayStyles += `
  .resource-cards { gap:5px; padding:2px 8px 3px }
  .resource-card { width:71px; flex-basis:71px; border-radius:7px }
  .resource-content {
    grid-template-rows:37px 15px; align-items:end; height:100%;
    gap:0 2px; padding:2px; border-radius:6px;
  }
  .resource-type,.resource-thumbnail { height:37px; align-self:stretch; grid-row:1 }
  .resource-name,.resource-ref { line-height:15px; grid-row:2 }
  .resource-remove { width:16px; height:16px; top:3px; right:3px }
  .resource-content[aria-pressed="true"] { background:#eaf3ff }
  .resource-card.has-note .resource-ref { text-decoration:underline dotted }
  .resource-card.has-diagnostic .resource-content { height:auto }
  .diagnostic-preview { width:100%; white-space:nowrap; font-size:10px }
  .screenshot-gallery.resource-cards {
    padding:4px; max-width:calc(100% - 24px); background:var(--paper);
    border-radius:9px; box-shadow:var(--shadow); z-index:4;
  }
  .screenshot-gallery .resource-content { height:auto; grid-template-columns:minmax(0,1fr) }
  .capture-actions { display:flex; justify-content:space-evenly; font-size:11px; padding-bottom:3px }
  .capture-actions button:hover { background:var(--surface) }
  .style-scope {
    min-width:0; max-width:54%; margin-left:auto; font:inherit; color:inherit;
    border:1px solid var(--line); background:var(--paper); border-radius:5px;
  }
  .resource-unavailable { margin:7px 0; color:var(--muted) }
  .resource-note { padding:3px 8px; min-height:0; overflow:auto }
  .resource-note-header { display:flex; align-items:center; gap:5px; color:var(--muted); font-size:11px }
  .resource-note-header span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
  .resource-note textarea { width:100%; padding:4px 6px; max-height:90px; border:1px solid var(--line); border-radius:5px }
`;

globalThis.annotationOverlayStyles += `
  .editor .catalog-browser { border-top:1px solid var(--line); min-height:65px }
  .capture-region {
    position:fixed; inset:0; pointer-events:auto; z-index:9; cursor:crosshair;
    background:#1113; touch-action:none; outline:none;
  }
  .capture-region-frame { position:fixed; border:2px solid #fff; outline:1px solid var(--outline);
    pointer-events:none; background:#ffffff1c; }
  .capture-region-guide { position:absolute; left:50%; bottom:24px; transform:translateX(-50%);
    padding:7px 12px; border-radius:10px; background:var(--dark); color:white; pointer-events:none;
    white-space:nowrap; }
`;
