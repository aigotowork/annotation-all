(() => {
  if (globalThis.AnnotationImageEditorCanvas) return;

  const palette = ["#151515", "#6b7280", "#93460f", "#e32120", "#f26a25", "#e9a009",
    "#12a458", "#078c81", "#06a9c5", "#2864e8", "#5144dd", "#9235dc", "#d82977"];
  const shapes = [["rect", "矩形"], ["ellipse", "椭圆"], ["line", "直线"], ["arrow", "箭头"]];
  const tools = ["pointer", "pin", "pen", "text", "eraser", ...shapes.map(([tool]) => tool)];
  const pinColor = "#7b38c7";
  const pinRadius = 15;
  const textFont = "22px system-ui, sans-serif";
  const textLineHeight = 28;
  const fileLimit = 2 * 1024 * 1024;

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function button(label, glyph, action) {
    const control = node("button", "image-tool", glyph);
    control.type = "button";
    control.title = label;
    control.setAttribute("aria-label", label);
    control.addEventListener("click", action);
    return control;
  }

  function createSvg(path, size = 16) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.7");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const graphic = document.createElementNS(ns, "path");
    graphic.setAttribute("d", path);
    svg.append(graphic);
    return svg;
  }

  function iconButton(label, path, action) {
    const control = button(label, "", action);
    control.append(createSvg(path, 17));
    return control;
  }

  function draw(context, mark) {
    const [start, last] = [mark.points[0], mark.points.at(-1)];
    context.save();
    context.lineWidth = mark.tool === "eraser" ? 18 : 3;
    context.strokeStyle = context.fillStyle = mark.color;
    context.lineJoin = context.lineCap = "round";
    context.beginPath();
    if (mark.tool === "pin") {
      context.font = "bold 11px system-ui, sans-serif";
      const width = Math.max(pinRadius * 2, context.measureText(String(mark.id)).width + 14);
      context.roundRect(start.x - width / 2, start.y - pinRadius, width, pinRadius * 2, pinRadius);
      context.fill();
      context.strokeStyle = "#fff";
      context.lineWidth = 2;
      context.stroke();
      context.fillStyle = "#fff";
      context.font = "bold 11px system-ui, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(mark.id, start.x, start.y);
    } else if (mark.tool === "text") {
      context.font = textFont;
      context.textBaseline = "top";
      mark.text.split("\n").forEach((line, index) => context.fillText(line, start.x, start.y + index * textLineHeight));
    } else if (mark.tool === "rect") {
      context.strokeRect(start.x, start.y, last.x - start.x, last.y - start.y);
    } else if (mark.tool === "ellipse") {
      context.ellipse((start.x + last.x) / 2, (start.y + last.y) / 2,
        Math.abs(last.x - start.x) / 2, Math.abs(last.y - start.y) / 2, 0, 0, Math.PI * 2);
      context.stroke();
    } else {
      if (mark.tool === "eraser") context.globalCompositeOperation = "destination-out";
      context.moveTo(start.x, start.y);
      for (const point of mark.points) context.lineTo(point.x, point.y);
      if (start === last) context.lineTo(last.x + 0.01, last.y);
      if (mark.tool === "arrow") {
        const angle = Math.atan2(last.y - start.y, last.x - start.x);
        for (const side of [-1, 1]) {
          context.moveTo(last.x, last.y);
          context.lineTo(last.x - 15 * Math.cos(angle + side * 0.48), last.y - 15 * Math.sin(angle + side * 0.48));
        }
      }
      context.stroke();
    }
    context.restore();
  }

  function readAttachment(file, newId) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ id: newId(), name: file.name, mimeType: file.type, byteLength: file.size, dataUrl: reader.result });
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  globalThis.AnnotationImageEditorCanvas = Object.freeze({
    palette,
    shapes,
    tools,
    pinColor,
    pinRadius,
    textFont,
    textLineHeight,
    fileLimit,
    node,
    button,
    createSvg,
    iconButton,
    draw,
    readAttachment,
  });
})();
