(() => {
  if (globalThis.annotationImageEditor) return;
  const { DocumentObject } = globalThis.AnnotationDocumentObjects;
  const palette = ["#151515", "#6b7280", "#93460f", "#e32120", "#f26a25", "#e9a009",
    "#12a458", "#078c81", "#06a9c5", "#2864e8", "#5144dd", "#9235dc", "#d82977"];
  const shapes = [["rect", "矩形"], ["ellipse", "椭圆"], ["line", "直线"], ["arrow", "箭头"]];
  const tools = ["pointer", "pin", "pen", "text", "eraser", ...shapes.map(([tool]) => tool)];
  const pinColor = "#7b38c7";
  const pinRadius = 15;
  const textFont = "22px system-ui, sans-serif";
  const textLineHeight = 28;
  const fileLimit = 2 * 1024 * 1024;

  const { ensureEditorStyles, resolveTheme } = globalThis.AnnotationImageEditorStyle;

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

  function readAttachment(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ id: newId(), name: file.name, mimeType: file.type, byteLength: file.size, dataUrl: reader.result });
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  const newId = globalThis.annotationRandomId;

  function open(root, bundle, options = {}) {
    const { onSave, onClose, title = "总图批注", labelFor = (mark) => mark.id } = options;
    ensureEditorStyles(root);

    const previous = bundle.imageReview;
    let marks = [...(previous?.marks ?? [])];
    const history = [];
    let nextPin = 1 + Math.max(0, ...marks.filter((mark) => mark.tool === "pin").map((mark) => Number(mark.id.slice(1))));
    const redo = [];
    const attachments = [...(previous?.attachments ?? [])];
    const image = node("canvas", "image-base");
    image.setAttribute("aria-label", "带编号的页面总图");
    const original = bundle.original ?? bundle.screenshot.dataUrl;
    let loaded = false;
    let failed = false;

    const view = node("section", "image-review");
    view.setAttribute("role", "dialog");
    view.setAttribute("aria-modal", "true");
    view.setAttribute("aria-label", title);
    view.dataset.theme = resolveTheme(root, options);
    view.dataset.state = "loading";

    const stage = node("div", "image-stage");
    const board = node("div", "image-board");
    const picture = node("div", "image-picture");
    const canvas = node("canvas", "image-ink");
    canvas.setAttribute("aria-label", "图片绘制区域");
    const context = canvas.getContext("2d");
    const sampleCanvas = node("canvas");
    sampleCanvas.width = sampleCanvas.height = 13;
    const sample = sampleCanvas.getContext("2d", { willReadFrequently: true });
    picture.append(image, canvas);
    board.append(picture);

    // In-stage error recovery panel (shown when image decoding fails)
    const errorPanel = node("div", "image-error-panel");
    errorPanel.setAttribute("role", "alert");
    errorPanel.hidden = true;
    const errorIcon = node("span", "image-error-icon");
    errorIcon.append(createSvg("M12 8v5m0 3.5h.01M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z", 20));
    const errorTitle = node("h3", "image-error-title", "图片无法打开");
    const errorDetail = node(
      "p",
      "image-error-detail",
      "图片数据已损坏或格式不受支持，无法载入标注画布。你可以重试加载或关闭编辑。",
    );
    const errorActions = node("div", "image-error-actions");
    const retryBtn = node("button", "image-error-btn image-error-btn-primary", "重试加载");
    retryBtn.type = "button";
    const dismissBtn = node("button", "image-error-btn", "关闭编辑");
    dismissBtn.type = "button";
    errorActions.append(retryBtn, dismissBtn);
    errorPanel.append(errorIcon, errorTitle, errorDetail, errorActions);

    stage.append(board, errorPanel);

    const controls = node("div", "image-controls");
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "图片工具");
    const optionsMenu = node("div", "image-options");
    const composer = node("div", "image-composer");
    const pinList = node("div", "image-pins");
    const fileList = node("div", "image-files");
    const description = node("textarea", "image-description");
    description.setAttribute("aria-label", "补充说明");
    description.placeholder = "添加说明…";
    description.maxLength = 4000;
    description.value = previous?.description?.body ?? "";
    const descriptionId = previous?.description?.id ?? newId();
    const actions = node("div", "image-actions");
    const status = node("span", "image-message");
    status.setAttribute("role", "status");
    const files = node("input");
    files.type = "file";
    files.multiple = true;
    files.hidden = true;

    let tool = "pointer";
    let color = "#e32120";
    let draft = null;
    let pending = false;
    let textForm = null;
    let menu = "";
    let closed = false;
    let scale = 1;
    let autoFit = true;
    let lastPointerId = null;
    let movement = null;

    function fitScale() {
      return Math.min((stage.clientWidth - 24) / image.width, (stage.clientHeight - 24) / image.height);
    }

    function setZoom(target, center = false) {
      if (!loaded || !Number.isFinite(target) || target <= 0) return;
      const outer = stage.getBoundingClientRect();
      const centerX = outer.left + stage.clientWidth / 2;
      const centerY = outer.top + stage.clientHeight / 2;
      const before = picture.getBoundingClientRect();
      const x = center || !before.width ? 0.5 : (centerX - before.left) / before.width;
      const y = center || !before.height ? 0.5 : (centerY - before.top) / before.height;
      const smallest = Math.min(0.1, fitScale());
      scale = Math.max(smallest, Math.min(Math.max(16, fitScale()), target));
      picture.style.width = image.width * scale + "px";
      const after = picture.getBoundingClientRect();
      stage.scrollLeft += after.left + after.width * x - centerX;
      stage.scrollTop += after.top + after.height * y - centerY;
      zoomValue.textContent = Math.round(scale * 100) + "%";
      zoomValue.setAttribute("aria-label", "适合窗口，当前缩放 " + zoomValue.textContent);
      zoomIn.disabled = scale >= Math.max(16, fitScale());
      zoomOut.disabled = scale <= smallest;
    }

    function zoomBy(factor) {
      if (!loaded || draft || movement || textForm) return;
      autoFit = false;
      setZoom(scale * factor);
    }

    function fitPicture() {
      if (!loaded || draft || movement || textForm) return;
      autoFit = true;
      setZoom(fitScale(), true);
    }

    function syncReadyState() {
      const ready = loaded && !failed;
      for (const control of toolButtons.values()) {
        control.disabled = !ready;
      }
      colorButton.disabled = !ready;
      undo.disabled = !ready || !history.length;
      again.disabled = !ready || !redo.length;
      zoom.hidden = !ready;
      zoomOut.disabled = !ready;
      zoomIn.disabled = !ready;
      zoomValue.disabled = !ready;
      save.disabled = !ready || pending || Boolean(textForm);
      board.hidden = failed;
      errorPanel.hidden = !failed;
      if (!ready && menu) {
        menu = "";
        refreshOptions();
      }
    }

    function repaint() {
      context.clearRect(0, 0, canvas.width, canvas.height);
      const current = marks.map((mark, index) => index === movement?.index ? movement.preview : mark);
      for (const mark of current) if (mark.tool !== "pin") draw(context, mark);
      if (draft) draw(context, draft);
      for (const mark of current) if (mark.tool === "pin") draw(context, { ...mark, id: labelFor(mark) });
      undo.disabled = !loaded || !history.length;
      again.disabled = !loaded || !redo.length;
    }

    function renderPins() {
      pinList.replaceChildren(...marks.flatMap((mark, index) => {
        if (mark.tool !== "pin") return [];
        const chip = node("div", "image-pin-row");
        const label = button("编辑图片批注 " + mark.id, "", () => textAt(mark.points[0], mark, index));
        label.append(node("span", "image-pin-id", labelFor(mark)), node("span", "image-pin-comment", mark.comment));
        chip.append(label, button("删除图片批注 " + mark.id, "×", () => replaceMarks(marks.filter((_, i) => i !== index))));
        return [chip];
      }));
    }

    function replaceMarks(next) {
      history.push(marks);
      marks = next;
      redo.length = 0;
      repaint();
      renderPins();
    }

    function stepHistory(from, to) {
      if (!loaded || !from.length || textForm || movement || draft) return false;
      to.push(marks);
      marks = from.pop();
      repaint();
      renderPins();
      return true;
    }

    function hitTest(point) {
      // Pins render above drawing strokes and can always be selected independently of erasure.
      for (let index = marks.length - 1; index >= 0; index--) {
        const mark = marks[index];
        if (mark.tool === "pin" && Math.hypot(point.x - mark.points[0].x, point.y - mark.points[0].y) <= pinRadius + 3) return index;
      }
      const erasers = [];
      for (let index = marks.length - 1; index >= 0; index--) {
        const mark = marks[index];
        if (mark.tool === "pin") continue;
        if (mark.tool === "eraser") {
          erasers.push(mark);
          continue;
        }
        if (mark.tool === "text" && !erasers.length) {
          const { x, y } = mark.points[0];
          const line = mark.text.split("\n")[Math.floor((point.y - y) / textLineHeight)];
          sample.font = textFont;
          if (line && point.x >= x && point.x <= x + sample.measureText(line).width) return index;
        }
        sample.clearRect(0, 0, 13, 13);
        sample.save();
        sample.translate(6 - point.x, 6 - point.y);
        draw(sample, mark);
        for (const eraser of erasers) draw(sample, eraser);
        sample.restore();
        if (sample.getImageData(0, 0, 13, 13).data.some((value, i) => i % 4 === 3 && value > 32)) return index;
      }
      return -1;
    }

    function deactivate(saveResult) {
      closed = true;
      resize.disconnect();
      view.remove();
      if (saveResult) onSave(saveResult);
      else onClose();
    }

    function finish() {
      if (!loaded || pending || textForm || lastPointerId !== null) return false;
      const output = node("canvas");
      output.width = canvas.width;
      output.height = canvas.height;
      const raster = output.getContext("2d");
      raster.drawImage(image, 0, 0);
      raster.drawImage(canvas, 0, 0);
      deactivate({
        dataUrl: output.toDataURL("image/png"),
        review: { description: { id: descriptionId, body: description.value.trim() }, marks, attachments },
        original,
      });
      return true;
    }

    function choose(next) {
      if (!tools.includes(next)) throw new Error("未知的图片工具");
      tool = next;
      menu = "";
      refreshOptions();
      canvas.dataset.tool = tool;
      for (const [key, control] of toolButtons) {
        control.setAttribute("aria-pressed", String(key === tool || (key === "shape" && shapes.some(([name]) => name === tool))));
      }
      return true;
    }

    function refreshOptions() {
      optionsMenu.hidden = !menu;
      optionsMenu.replaceChildren();
      if (menu === "shapes") {
        shapes.forEach(([key, label]) => {
          const item = button(label, label, () => editor.setTool(key));
          item.setAttribute("aria-pressed", String(tool === key));
          optionsMenu.append(item);
        });
      } else if (menu === "color") {
        optionsMenu.append(...palette.map((value) => {
          const swatch = button("使用颜色 " + value, "", () => {
            color = value;
            colorButton.style.setProperty("--swatch", color);
            menu = "";
            refreshOptions();
          });
          swatch.classList.add("image-swatch");
          swatch.style.setProperty("--swatch", value);
          swatch.setAttribute("aria-pressed", String(color === value));
          return swatch;
        }));
        const custom = node("input");
        custom.type = "color";
        custom.value = color;
        custom.setAttribute("aria-label", "自定义画笔颜色");
        custom.addEventListener("input", () => {
          color = custom.value;
          colorButton.style.setProperty("--swatch", color);
        });
        optionsMenu.append(custom);
      }
    }

    function toggleMenu(next) {
      if (!loaded) return;
      menu = menu === next ? "" : next;
      refreshOptions();
    }

    function position(event) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(canvas.width, Math.round((event.clientX - rect.x) * canvas.width / rect.width))),
        y: Math.max(0, Math.min(canvas.height, Math.round((event.clientY - rect.y) * canvas.height / rect.height))),
      };
    }

    function commit(mark) {
      draft = null;
      replaceMarks([...marks, mark]);
    }

    function textAt(point, existing, index) {
      if (textForm) return;
      const pin = (existing?.tool ?? tool) === "pin";
      const label = pin ? "图片定位评论" : "图片文字";
      const form = node("div", "image-text-form");
      form.style.left = Math.min(point.x * scale, Math.max(0, picture.clientWidth - 222)) + "px";
      form.style.top = Math.min(point.y * scale, Math.max(0, picture.clientHeight - 100)) + "px";
      const input = node("textarea");
      input.setAttribute("aria-label", label);
      input.placeholder = "输入" + label + "…";
      input.maxLength = 1000;
      input.value = existing ? (pin ? existing.comment : existing.text) : "";
      const dismiss = () => {
        form.remove();
        textForm = null;
        save.disabled = pending || !loaded;
      };
      const confirm = () => {
        const text = input.value.trim();
        if (!text) return;
        if (existing) {
          const changes = pin ? { comment: text } : { text };
          if (text !== (pin ? existing.comment : existing.text)) {
            replaceMarks(marks.map((mark, i) => i === index ? { ...mark, ...changes } : mark));
          }
        } else if (pin) {
          const anchor = {
            x: Math.max(pinRadius, Math.min(canvas.width - pinRadius, point.x)),
            y: Math.max(pinRadius, Math.min(canvas.height - pinRadius, point.y)),
          };
          commit({ tool: "pin", id: "A" + nextPin++, resourceId: newId(), points: [anchor], region: { ...point }, color: pinColor, comment: text });
        } else {
          commit({ tool: "text", points: [point], color, text });
        }
        dismiss();
      };
      textForm = { getState: () => ({ tool: pin ? "pin" : "text", index, text: input.value }),
        applyOrDismiss: () => input.value.trim() ? confirm() : dismiss() };
      const accept = button("应用" + label, "✓", confirm);
      accept.disabled = !input.value.trim();
      input.addEventListener("input", () => { accept.disabled = !input.value.trim(); });
      form.append(input, accept, button("取消" + label, "×", dismiss));
      form.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        dismiss();
      });
      picture.append(form);
      save.disabled = true;
      input.focus();
    }

    function translateMark(originalMark, dx, dy) {
      const origin = originalMark.points[0];
      const inset = originalMark.tool === "pin" ? pinRadius : 0;
      const clamp = (value, extent) => Math.max(inset, Math.min(extent - inset, value));
      dx = clamp(origin.x + dx, canvas.width) - origin.x;
      dy = clamp(origin.y + dy, canvas.height) - origin.y;
      if (!dx && !dy) return originalMark;
      return {
        ...originalMark,
        points: originalMark.points.map(({ x, y }) => ({ x: x + dx, y: y + dy })),
        ...(originalMark.tool === "pin" && { region: {
          x: Math.max(0, Math.min(canvas.width, originalMark.region.x + dx)),
          y: Math.max(0, Math.min(canvas.height, originalMark.region.y + dy)),
        } }),
      };
    }

    function movePreview(point) {
      const { original: originMark, start } = movement;
      movement.preview = translateMark(originMark, point.x - start.x, point.y - start.y);
      movement.dragged ||= Math.hypot(point.x - start.x, point.y - start.y) * scale >= 3;
      movement.changed = movement.dragged && movement.preview !== originMark;
      repaint();
    }

    function moveMark(index, mark) {
      if (mark === marks[index]) return false;
      replaceMarks(marks.map((current, i) => i === index ? mark : current));
      return true;
    }

    canvas.addEventListener("pointerdown", (event) => {
      if (!loaded || event.button !== 0 || lastPointerId !== null) return;
      event.preventDefault();
      textForm?.applyOrDismiss();
      const point = position(event);
      const index = tool === "eraser" ? -1 : hitTest(point);
      if (index >= 0) {
        movement = { index, start: point, original: marks[index], preview: marks[index] };
      } else if (!["pointer", "text", "pin"].includes(tool)) {
        draft = { tool, color, points: [point] };
      }
      lastPointerId = event.pointerId;
      canvas.setPointerCapture(event.pointerId);
      repaint();
    });
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerId !== lastPointerId || (!draft && !movement)) return;
      const point = position(event);
      if (movement) {
        movePreview(point);
        if (movement.dragged) canvas.dataset.dragging = "true";
        return;
      }
      if (draft.tool === "pen" || draft.tool === "eraser") draft.points.push(point);
      else draft.points[1] = point;
      repaint();
    });
    canvas.addEventListener("pointerup", (event) => {
      if (event.pointerId !== lastPointerId) return;
      lastPointerId = null;
      if (movement) {
        movePreview(position(event));
        const { index, original: originMark, preview, changed, dragged } = movement;
        movement = null;
        delete canvas.dataset.dragging;
        if (changed) moveMark(index, preview);
        else if (!dragged && (originMark.tool === "pin" || (originMark.tool === "text" && tool === "text"))) {
          textAt(originMark.points[0], originMark, index);
        }
        repaint();
      } else if (draft) {
        draft.points.push(position(event));
        commit(draft);
      } else if (tool === "text" || tool === "pin") {
        textAt(position(event));
      }
    });
    canvas.addEventListener("dblclick", (event) => {
      if (!loaded || textForm || tool === "eraser") return;
      const index = hitTest(position(event));
      const mark = marks[index];
      if (mark?.tool === "text") textAt(mark.points[0], mark, index);
    });
    canvas.addEventListener("lostpointercapture", (event) => {
      if (event.pointerId !== lastPointerId) return;
      lastPointerId = null;
      draft = movement = null;
      delete canvas.dataset.dragging;
      repaint();
    });

    function renderFiles() {
      fileList.replaceChildren(...attachments.map((attachment, index) => {
        const chip = node("div", "image-file");
        const label = node("span", "", attachment.name);
        label.title = attachment.name;
        chip.append(label, button("移除 " + attachment.name, "×", () => {
          attachments.splice(index, 1);
          renderFiles();
        }));
        return chip;
      }));
    }

    files.addEventListener("change", async () => {
      const chosen = [...files.files];
      files.value = "";
      if (!chosen.length || pending) return;
      if (chosen.length + attachments.length > 5 ||
          chosen.some((file) => file.size > fileLimit) ||
          [...chosen, ...attachments].reduce((total, file) => total + (file.byteLength ?? file.size), 0) > 6 * 1024 * 1024) {
        status.textContent = "最多 5 个文件，单个 2 MB，合计 6 MB";
        return;
      }
      pending = save.disabled = true;
      try {
        const read = await Promise.all(chosen.map(readAttachment));
        if (closed) return;
        attachments.push(...read);
        status.textContent = "完成后，当前页面脚本可读取所选附件";
        renderFiles();
      } catch {
        status.textContent = "读取附件失败";
      } finally {
        pending = false;
        save.disabled = Boolean(textForm) || !loaded;
      }
    });

    class ImageEditor extends DocumentObject {
      get state() {
        return { tool, tools, color, loaded, scale, marks, description: description.value,
          attachments: attachments.map(({ dataUrl, ...metadata }) => metadata),
          text: textForm?.getState() ?? null, draft, dragging: movement && { index: movement.index, mark: movement.preview },
          canUndo: Boolean(history.length), canRedo: Boolean(redo.length) };
      }
      setTool(nextTool) { return choose(nextTool); }
      move(index, delta) {
        if (!Number.isInteger(index) || !marks[index]) throw new Error("找不到图片图形");
        if (!Number.isFinite(delta?.dx) || !Number.isFinite(delta?.dy)) throw new Error("无效的移动距离");
        if (!loaded || textForm || lastPointerId !== null) throw new Error("请先完成当前图片操作");
        return moveMark(index, translateMark(marks[index], delta.dx, delta.dy));
      }
      undo() { return stepHistory(history, redo); }
      redo() { return stepHistory(redo, history); }
      save() { return finish(); }
      cancel() { if (closed) return false; deactivate(); return true; }
    }

    const editor = new ImageEditor();
    retryBtn.addEventListener("click", () => { void loadPicture(); });
    dismissBtn.addEventListener("click", () => editor.cancel());

    const toolButtons = new Map([
      ["pointer", iconButton("选择与移动", "M5 3l13 8-6 1.8L9.5 19 5 3Z", () => editor.setTool("pointer"))],
      ["pin", iconButton("添加定位评论", "M5 5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm3 5h8m-8 4h5", () => editor.setTool("pin"))],
      ["pen", iconButton("画笔", "M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5Z", () => editor.setTool("pen"))],
      ["text", iconButton("图片文字", "M5 6h14M12 6v13M9 19h6", () => editor.setTool("text"))],
      ["shape", iconButton("图形", "M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5Z", () => toggleMenu("shapes"))],
    ]);
    const colorButton = button("画笔颜色", "", () => toggleMenu("color"));
    colorButton.classList.add("image-swatch");
    colorButton.style.setProperty("--swatch", color);
    const eraser = iconButton("橡皮擦", "M15 4l5 5-9 9H6l-3-3 12-11Zm-4 14h9", () => editor.setTool("eraser"));
    toolButtons.set("eraser", eraser);

    const undo = iconButton("撤销图片批注", "M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11", () => editor.undo());
    const again = iconButton("重做图片批注", "M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13", () => editor.redo());
    const close = iconButton("关闭截图编辑", "M6 6l12 12M18 6L6 18", () => editor.cancel());
    close.classList.add("image-close");

    const add = iconButton("添加文件", "M12 5v14M5 12h14", () => files.click());
    const save = iconButton("完成反馈", "M5 13l4 4L19 7", () => editor.save());
    save.classList.add("image-finish");

    const dividerHistory = node("span", "image-controls-divider");
    dividerHistory.setAttribute("role", "separator");
    const dividerExit = node("span", "image-controls-divider");
    dividerExit.setAttribute("role", "separator");

    actions.append(add, status, save);
    composer.append(pinList, fileList, description, actions, files);
    controls.append(
      ...[...toolButtons.values()].filter((control) => control !== eraser),
      colorButton,
      eraser,
      dividerHistory,
      undo,
      again,
      dividerExit,
      close,
      optionsMenu,
    );

    const zoom = node("div", "image-zoom");
    zoom.setAttribute("role", "group");
    zoom.setAttribute("aria-label", "图片缩放");
    const zoomOut = button("缩小图片", "−", () => zoomBy(1 / 1.25));
    const zoomIn = button("放大图片", "+", () => zoomBy(1.25));
    const zoomValue = button("适合窗口，当前缩放 100%", "100%", fitPicture);
    zoomValue.classList.add("image-zoom-value");
    zoom.append(zoomOut, zoomValue, zoomIn);

    view.append(stage, zoom, controls, composer);
    stage.addEventListener("wheel", (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      zoomBy(event.deltaY < 0 ? 1.1 : 1 / 1.1);
    }, { passive: false });
    view.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      editor.cancel();
    });

    const resize = new ResizeObserver(() => {
      if (closed) { resize.disconnect(); return; }
      if (loaded && autoFit && !draft && !movement && !textForm) setZoom(fitScale(), true);
    });
    resize.observe(stage);

    async function loadPicture() {
      loaded = false;
      failed = false;
      view.dataset.state = "loading";
      status.textContent = "";
      syncReadyState();

      try {
        const bytes = Uint8Array.from(atob(original.split(",")[1]), (char) => char.charCodeAt(0));
        const mimeType = original.slice(5, original.indexOf(";"));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: mimeType }), { imageOrientation: "from-image" });
        if (closed) { bitmap.close(); return; }
        image.width = canvas.width = bitmap.width;
        image.height = canvas.height = bitmap.height;
        image.getContext("2d").drawImage(bitmap, 0, 0);
        bitmap.close();
        loaded = true;
        failed = false;
        view.dataset.state = "ready";
        syncReadyState();
        fitPicture();
        repaint();
      } catch {
        if (closed) return;
        loaded = false;
        failed = true;
        view.dataset.state = "error";
        status.textContent = "图片无法打开";
        syncReadyState();
      }
    }

    root.append(view);
    editor.setTool("pointer");
    syncReadyState();
    renderFiles();
    renderPins();
    close.focus();
    void loadPicture();
    return editor;
  }

  globalThis.annotationImageEditor = { open };
})();
