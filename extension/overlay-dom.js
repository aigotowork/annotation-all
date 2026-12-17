(() => {
  if (globalThis.AnnotationOverlayDom) return;

  const iconPaths = {
    eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
    hidden: "m3 3 18 18M10 6.2a11 11 0 0 1 2-.2c6.5 0 10 6 10 6a16 16 0 0 1-3.4 3.8M6.2 7.9A16 16 0 0 0 2 12s3.5 6 10 6a11 11 0 0 0 4-.8",
    library: "M4 5h16v14H4zM14 5v14M7 9h4m-4 4h4",
    trash: "M4 7h16m-10 0V4h4v3m4 0-1 13H7L6 7m4 4v5m4-5v5",
    sliders: "M4 8h6m4 0h6M4 16h10m4 0h2M14 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm4 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
    close: "m6 6 12 12M18 6 6 18",
    check: "m5 12 4 4L19 6",
    layout: "M3 4h18v16H3zM3 9h18M9 9v11",
    reset: "M5 10a7 7 0 1 1 1 7m-1-7V5m0 5h5",
    screen: "M3 5h18v12H3zm6 15h6m-3-3v3",
    pause: "M9 6v12m6-12v12",
    play: "m9 5 10 7-10 7z",
    stop: "M7 7h10v10H7z",
    plus: "M5 12h14M12 5v14",
    grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
    pick: "M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4m0 6v4a1 1 0 0 1-1 1h-4m-6 0H5a1 1 0 0 1-1-1v-4m4-3h8m-4-4v8",
    attachment: "m8 14 6-6a2.2 2.2 0 0 1 3 3l-8 8a4 4 0 0 1-6-6L13 3a5 5 0 0 1 7 7l-9 9",
    picture: "M4 5h16v14H4zM4 16l4-4 4 4 3-3 5 5M15 9h.01",
    copy: "M8 8h12v12H8zM16 4H4v12",
    link: "m10 14 4-4m-6 6-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1",
  };

  function colorHex(value) {
    if (/^#[a-f0-9]{6}$/i.test(value)) return value;
    const rgb = value.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    return rgb ? "#" + rgb.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, "0")).join("") : "#000000";
  }

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function button(label, action, className) {
    const control = node("button", className, label);
    control.type = "button";
    control.addEventListener("click", (event) => {
      if (event.isTrusted) action();
    });
    return control;
  }

  function icon(symbol) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", iconPaths[symbol]);
    path.setAttribute("stroke-width", symbol === "grip" ? "3" : "1.65");
    svg.append(path);
    return svg;
  }

  function iconButton(label, symbol, action, className = "tool") {
    const control = button("", action, className);
    control.append(icon(symbol));
    control.setAttribute("aria-label", label);
    control.title = label;
    return control;
  }

  function dragHandle(panel, label, onMove) {
    const handle = node("button", "drag-handle");
    handle.append(icon("grip"));
    handle.type = "button";
    handle.title = label;
    handle.setAttribute("aria-label", label);
    let offset = null;
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const rect = panel.getBoundingClientRect();
      offset = { x: event.clientX - rect.x, y: event.clientY - rect.y };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", (event) => {
      if (offset) onMove({ x: event.clientX - offset.x, y: event.clientY - offset.y });
    });
    handle.addEventListener("lostpointercapture", () => { offset = null; });
    handle.addEventListener("keydown", (event) => {
      const delta = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[event.key];
      if (!delta) return;
      event.preventDefault();
      const rect = panel.getBoundingClientRect();
      onMove({ x: rect.x + delta[0], y: rect.y + delta[1] });
    });
    return handle;
  }

  function place(element, x, y) {
    element.style.left = x + "px";
    element.style.top = y + "px";
  }

  function placePanel(element, x, y) {
    const { width, height } = element.getBoundingClientRect();
    place(element, Math.max(8, Math.min(x, innerWidth - width - 8)),
      Math.max(8, Math.min(y, innerHeight - height - 8)));
  }

  function imageThumbnail(entry) {
    const thumbnail = node("canvas", "resource-thumbnail");
    thumbnail.width = 84;
    thumbnail.height = 64;
    const source = entry.previewDataUrl || entry.dataUrl;
    const comma = source.indexOf(",");
    const bytes = Uint8Array.from(atob(source.slice(comma + 1)), (char) => char.charCodeAt(0));
    createImageBitmap(new Blob([bytes], { type: source.slice(5, source.indexOf(";")) })).then((bitmap) => {
      const scale = Math.min(thumbnail.width / bitmap.width, thumbnail.height / bitmap.height);
      const width = bitmap.width * scale;
      const height = bitmap.height * scale;
      thumbnail.getContext("2d").drawImage(bitmap, (thumbnail.width - width) / 2,
        (thumbnail.height - height) / 2, width, height);
      bitmap.close();
    }).catch(() => {});
    return thumbnail;
  }

  function createRegionPicker(captureRegion, onSelect) {
    const surface = node("div", "capture-region");
    const frame = node("div", "capture-region-frame");
    surface.setAttribute("aria-label", "拖动选择截图范围，按 Esc 取消");
    surface.tabIndex = -1;
    surface.append(frame, node("span", "capture-region-guide", "拖动选择截图范围 · Esc 取消"));
    let start = null;
    const point = (event) => ({
      x: Math.max(0, Math.min(innerWidth, event.clientX)),
      y: Math.max(0, Math.min(innerHeight, event.clientY)),
    });
    surface.addEventListener("pointerdown", (event) => {
      if (!event.isTrusted || event.button !== 0 || start) return;
      event.preventDefault();
      start = point(event);
      frame.hidden = true;
      surface.setPointerCapture(event.pointerId);
    });
    surface.addEventListener("pointermove", (event) => {
      if (!start) return;
      const box = captureRegion.rectangle(start, point(event));
      place(frame, box.x, box.y);
      frame.style.width = box.width + "px";
      frame.style.height = box.height + "px";
      frame.hidden = false;
    });
    surface.addEventListener("pointerup", (event) => {
      if (!event.isTrusted || !start) return;
      const box = captureRegion.rectangle(start, point(event));
      start = null;
      frame.hidden = true;
      if (box.width < 8 || box.height < 8) return;
      onSelect(box);
    });
    surface.addEventListener("lostpointercapture", () => { start = null; frame.hidden = true; });
    frame.hidden = true;
    return surface;
  }

  globalThis.AnnotationOverlayDom = Object.freeze({
    colorHex,
    node,
    button,
    icon,
    iconButton,
    dragHandle,
    place,
    placePanel,
    imageThumbnail,
    createRegionPicker,
  });
})();
