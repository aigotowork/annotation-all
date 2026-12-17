(() => {
  if (globalThis.AnnotationOverlayViews) return;

  const { colorHex, node, button, icon, iconButton, dragHandle, place, imageThumbnail } = globalThis.AnnotationOverlayDom;

  function renderPropertyPanel({ overlay, selected, activeResource, activeClass, setActiveClass, preview, materialMention, recordProperty }) {
    const { properties, elementLabel, adjustment, styleScope } = overlay;
    const entry = selected.resources.find(({ id }) => id === activeResource);
    const element = selected.elementHandles.get(activeResource);
    const available = Boolean(element?.isConnected);
    properties.replaceChildren();
    elementLabel.textContent = entry?.observed ? materialMention(entry) + " <" + entry.observed.tag + ">" : "元素样式";
    const firstElement = selected.resources.find(({ kind, id }) => kind === "dom-element" &&
      selected.elementHandles.get(id)?.isConnected);
    adjustment.disabled = !firstElement;
    const classes = available ? [...element.classList] : [];
    styleScope.hidden = !classes.length;
    const localOption = node("option", "", "此元素");
    localOption.value = "";
    styleScope.replaceChildren(localOption, ...classes.map((className) => {
      const option = node("option", "", "." + className);
      option.value = className;
      return option;
    }));
    const nextClass = classes.includes(activeClass) ? activeClass : "";
    if (nextClass !== activeClass) setActiveClass(nextClass);
    styleScope.value = nextClass;
    if (!available) {
      properties.append(node("p", "resource-unavailable", "当前页面已找不到这个元素"));
      return;
    }
    for (const [property, label] of preview.fields) {
      if ((nextClass && property === "text") || !preview.supported(element, property)) continue;
      const previous = selected.changes.find((change) => change.property === property &&
        change.elementResourceId === activeResource && (change.className ?? "") === nextClass);
      const from = previous?.from ?? preview.read(element, property);
      const row = node("div", "property");
      const caption = node("span", "", label);
      const field = node("span", "field");
      const input = node("input");
      input.type = "text";
      input.setAttribute("aria-label", label);
      input.value = previous?.to ?? from;
      const reset = iconButton("重置" + label, "reset", () => {
        input.value = from;
        commit();
      }, "reset");
      const isColor = property === "color" || property === "background-color";
      const swatch = isColor ? node("input") : null;
      if (swatch) {
        swatch.type = "color";
        swatch.setAttribute("aria-label", "选择" + label);
        swatch.value = colorHex(preview.read(element, property));
        swatch.addEventListener("input", () => {
          input.value = swatch.value;
          commit();
        });
        field.append(swatch);
      }
      function commit() {
        const value = input.value.trim();
        const valid = value === from || preview.valid(property, value);
        input.setAttribute("aria-invalid", String(!valid));
        if (!valid) return;
        recordProperty(activeResource, nextClass, property, from, value);
        if (swatch) swatch.value = colorHex(preview.read(element, property));
      }
      input.addEventListener("input", commit);
      field.append(input);
      row.append(caption, reset, field);
      properties.append(row);
    }
  }

  function createResizeHandle(panel, onStart, onRender) {
    const handle = node("button", "resize-handle");
    handle.type = "button";
    handle.setAttribute("aria-label", "调整评论卡大小");
    handle.title = "调整评论卡大小";
    let start = null;
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const rect = panel.getBoundingClientRect();
      onStart({ x: rect.x, y: rect.y });
      start = { x: event.clientX, y: event.clientY, width: rect.width, height: rect.height };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", (event) => {
      if (!start) return;
      const width = innerWidth - 24;
      const height = innerHeight - 24;
      panel.style.width = Math.min(width, Math.max(230, start.width + event.clientX - start.x)) + "px";
      panel.style.height = Math.min(height, Math.max(100, start.height + event.clientY - start.y)) + "px";
      onRender();
    });
    handle.addEventListener("lostpointercapture", () => { start = null; onRender(); });
    return handle;
  }

  function createMarkerButton({ id, resourceId, notes, viewport, isBusy, onSelect, onMove }) {
    const positionForMarker = () => resourceId
      ? notes.resourcePositions(id, viewport()).get(resourceId) : notes.positions(viewport()).get(id);
    const marker = button(String(notes.get(id).label), () => {
      if (isBusy()) return;
      onSelect(id, resourceId);
    }, "marker");
    let start = null;
    let moved = false;
    marker.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || isBusy(true)) return;
      const point = positionForMarker();
      start = { point, x: event.clientX, y: event.clientY };
      moved = false;
      marker.setPointerCapture(event.pointerId);
    });
    marker.addEventListener("pointermove", (event) => {
      if (!start) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      onMove(id, resourceId, { x: start.point.x + dx, y: start.point.y + dy });
    });
    marker.addEventListener("lostpointercapture", () => { start = null; });
    marker.addEventListener("click", (event) => {
      if (!moved || event.detail === 0) return;
      moved = false;
      event.stopImmediatePropagation();
    }, true);
    marker.addEventListener("keydown", (event) => {
      const delta = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
      if (!delta || isBusy(true)) return;
      const { x, y } = positionForMarker();
      event.preventDefault();
      onMove(id, resourceId, { x: x + delta[0], y: y + delta[1] });
    });
    return marker;
  }

  function renderScreenshotGallery({ overlay, notes, images, copyScreenshot, download, persistDraft, render }) {
    overlay.gallery.replaceChildren(...notes.screenshots.map((entry) => {
      const { id, name } = entry;
      const row = node("div", "resource-card");
      const edit = button("", () => images.open(id), "resource-content");
      edit.dataset.screenshot = id;
      edit.setAttribute("aria-label", "编辑截图：" + name);
      const caption = node("span", "resource-name", name);
      caption.title = name;
      edit.append(imageThumbnail(entry), caption);
      const remove = iconButton("移除截图：" + name, "close", () => {
        notes.removeScreenshot(id);
        persistDraft();
        renderScreenshotGallery({ overlay, notes, images, copyScreenshot, download, persistDraft, render });
        render();
        const next = overlay.gallery.querySelector("[data-screenshot]");
        if (next) next.focus();
        else overlay.chromeShell.focusControl("pause");
      }, "resource-remove");
      const actions = node("div", "capture-actions");
      const png = { screenshot: { dataUrl: entry.previewDataUrl || entry.dataUrl } };
      const copy = button("复制 PNG", () => copyScreenshot(png));
      const save = button("下载", () => download.image(png));
      copy.setAttribute("aria-label", "复制截图：" + name);
      save.setAttribute("aria-label", "下载截图：" + name);
      actions.append(copy, save);
      row.append(edit, remove, actions);
      return row;
    }));
  }

  function renderResourceCards({
    overlay, editor, activeResource, materialMention, openResourceEditor,
    removeResource, previewElementDetails, materials, entryLabel,
  }) {
    if (!editor) return;
    const visible = editor.resources.filter(({ kind, target }) => target || kind !== "viewport-point");
    overlay.resourceList.hidden = !visible.length;
    overlay.resourceList.replaceChildren(...visible.map((entry) => {
      const description = entry.observed?.textExcerpt || entry.observed?.tag || entry.name || entry.url || entry.text || "资料";
      const image = entry.kind === "image" && !entry.target;
      const row = node("div", "resource-card");
      if (entry.details) row.classList.add("has-diagnostic");
      const name = node("span", "resource-name", description);
      name.title = description;
      const reference = node("span", "resource-ref", materialMention(entry));
      const content = button("", () => openResourceEditor(entry), "resource-content");
      content.setAttribute("aria-label", (entry.target ? "查看原素材 " : "编辑 ") + materialMention(entry) + " " + description);
      content.setAttribute("aria-pressed", String(entry.id === activeResource &&
        (!overlay.editor.classList.contains("compact") || !overlay.resourceNote.hidden)));
      if (entry.note?.body.trim()) row.classList.add("has-note");
      if (image) content.append(imageThumbnail(entry));
      else {
        const thumb = node("span", "resource-type");
        if (entry.kind === "dom-element" && !entry.target) {
          thumb.textContent = entry.observed.textExcerpt || "<" + entry.observed.tag + ">";
          if (entry.observed.previewColor) thumb.style.color = entry.observed.previewColor;
          if (entry.observed.previewBackground) thumb.style.backgroundColor = entry.observed.previewBackground;
        } else thumb.append(icon(entry.kind === "http-link" ? "link" : "attachment"));
        content.append(thumb);
      }
      content.append(reference, name);
      if (entry.target) void materials.library.resource(entry.target).browse().then((target) => {
        const title = target.state === "missing" ? "素材缺失 · " + description : entryLabel(target);
        name.textContent = name.title = title;
        content.setAttribute("aria-label", "查看原素材 " + materialMention(entry) + " " + title);
      }).catch(() => {});
      const remove = iconButton("移除资料 " + description, "close", () => removeResource(editor, entry), "resource-remove");
      row.append(content);
      if (entry.kind === "dom-element" && entry.details) {
        row.append(button("详细信息", () => previewElementDetails(entry), "quiet diagnostic-preview"));
      }
      row.append(remove);
      return row;
    }));
  }

  function syncMarkerLayer({
    overlay, notes, selected, draft, paused, markersVisible, capturing, selectingRegion, imageEditor,
    addressKey, markerLayout, markerEntries, unsavedMarkerEntries, markerButton,
  }) {
    const { markers, markerLayer, draftResources } = overlay;
    const positions = markerLayout();
    const live = new Set();
    for (const note of notes.values()) {
      const view = selected?.id === note.id ? selected : note;
      for (const entry of markerEntries(view, positions.get(note.id))) {
        const resourceId = entry.primary ? null : entry.resourceId;
        const key = note.id + ":" + (resourceId ?? "");
        live.add(key);
        let marker = markers.get(key);
        if (!marker) {
          marker = markerButton(note.id, resourceId);
          markers.set(key, marker);
          markerLayer.append(marker);
        }
        const resource = view.resources.find(({ id }) => id === entry.resourceId);
        const target = resource?.observed?.textExcerpt || resource?.observed?.tag;
        const label = "标注 " + note.label + "：" + (note.comment || "样式调整") + (target ? " · " + target : "");
        const address = draft?.addresses?.[entry.primary ? note.id : `${note.id}:${entry.resourceId}`];
        marker.textContent = address ? addressKey(address) : String(note.label);
        marker.setAttribute("aria-label", label + (address ? ` · ${addressKey(address)}` : ""));
        marker.title = label;
        marker.hidden = paused || (!markersVisible && !capturing) ||
          Boolean(entry.resourceId && !resource);
        if (entry.point) place(marker, entry.point.x, entry.point.y);
      }
    }
    for (const [key, marker] of markers) {
      if (live.has(key)) continue;
      marker.remove();
      markers.delete(key);
    }
    draftResources.hidden = !selected || paused || selectingRegion || (!markersVisible && !capturing) || Boolean(imageEditor);
    if (draftResources.hidden) return;
    draftResources.replaceChildren(...unsavedMarkerEntries(selected).map(({ point, resourceId }) => {
      const address = draft?.addresses?.[`${selected.id}:${resourceId}`];
      const marker = node("div", "marker draft-marker", address ? addressKey(address) : String(selected.label));
      place(marker, point.x, point.y);
      return marker;
    }));
  }

  function createCommentEditorPanel(handlers) {
    const editor = node("div", "editor compact");
    editor.setAttribute("role", "group");
    editor.setAttribute("aria-label", "标注评论");
    const editorTop = node("div", "editor-top");
    const adjustment = iconButton("调整元素样式", "sliders", () => handlers.onToggleAdjustment(editor), "icon");
    const input = node("textarea");
    input.setAttribute("aria-label", "添加评论");
    input.placeholder = "添加评论…";
    input.maxLength = 2000;
    input.rows = 1;
    input.addEventListener("input", handlers.onCommentInput);
    input.addEventListener("keydown", (event) => {
      if (event.isComposing || event.key !== "Enter" || (!event.metaKey && !event.ctrlKey)) return;
      event.preventDefault();
      handlers.onSave();
    });
    const quickSave = iconButton("保存评论", "check", handlers.onSave, "icon confirm");
    input.addEventListener("paste", handlers.onPaste);
    const files = node("input");
    files.type = "file";
    files.multiple = true;
    files.hidden = true;
    files.addEventListener("change", () => {
      const chosen = [...files.files];
      files.value = "";
      handlers.onFilesChosen(chosen);
    });
    const resourceList = node("div", "resource-cards");
    const editorTools = node("div", "composer-tools");
    const addFile = iconButton("添加文件或图片", "attachment", () => {
      handlers.onBeforePickFiles();
      files.click();
    }, "composer-tool");
    const cancelCompact = iconButton("取消评论", "close", handlers.onCancel, "composer-tool");
    const addMaterial = iconButton("添加素材", "plus", handlers.onToggleMaterialPicker, "composer-tool");
    editorTools.append(addMaterial, addFile, cancelCompact, files);
    editorTop.append(adjustment, input, quickSave);
    const elementBar = node("div", "element-bar");
    const elementLabel = node("span");
    const styleScope = node("select", "style-scope");
    styleScope.setAttribute("aria-label", "样式作用域");
    styleScope.addEventListener("change", () => handlers.onStyleScopeChange(styleScope.value));
    elementBar.append(elementLabel, styleScope);
    const editorGrip = dragHandle(editor, "移动评论面板", handlers.onMoveEditor);
    editorGrip.classList.add("editor-grip");
    const properties = node("div", "properties");
    const resourceNote = node("section", "resource-note");
    resourceNote.hidden = true;
    const noteHeader = node("div", "resource-note-header");
    const resourceNoteTitle = node("span");
    noteHeader.append(resourceNoteTitle, iconButton("关闭资料批注", "close", () => {
      resourceNote.hidden = true;
      handlers.onCloseResourceNote();
    }, "composer-tool"));
    const resourceNoteInput = node("textarea");
    resourceNoteInput.placeholder = "为这份资料添加批注…";
    resourceNoteInput.setAttribute("aria-label", "资料批注");
    resourceNoteInput.rows = 1;
    resourceNoteInput.maxLength = 2000;
    resourceNoteInput.addEventListener("input", () => handlers.onResourceNoteInput(resourceNoteInput.value));
    resourceNote.append(noteHeader, resourceNoteInput);
    const footer = node("div", "editor-footer");
    const deleteNote = button("删除", handlers.onDelete, "quiet");
    const cancel = button("取消", handlers.onCancel, "quiet");
    const save = iconButton("保存标注", "check", handlers.onSave, "icon confirm");
    footer.append(cancel, deleteNote, save);
    editor.append(
      editorGrip, editorTop, resourceList, resourceNote, editorTools,
      handlers.pickerElement, elementBar, properties, footer, handlers.resizeHandle(editor),
    );
    return {
      editor, input, save, quickSave, deleteNote, adjustment, elementBar, elementLabel,
      properties, footer, resourceList, cancelCompact, styleScope, resourceNote, resourceNoteTitle, resourceNoteInput,
    };
  }

  globalThis.AnnotationOverlayViews = Object.freeze({
    renderPropertyPanel,
    createResizeHandle,
    createMarkerButton,
    renderScreenshotGallery,
    renderResourceCards,
    syncMarkerLayer,
    createCommentEditorPanel,
    place,
  });
})();
