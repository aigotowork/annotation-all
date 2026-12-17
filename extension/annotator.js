(() => {
  if (globalThis.annotationAllController) return;

  let notes = new globalThis.AnnotationAllSession();
  const { BrowserDownloadDestination, ImageClipboardDestination } =
    globalThis.AnnotationDeliveryAdapters;
  const references = globalThis.CommentReferences;
  const resourceId = globalThis.annotationRandomId;
  const reactInspection = new globalThis.AnnotationReactInspection();
  const { BrowserLibrary, AnnotationMaterialPicker, entryLabel, addressKey } = globalThis.AnnotationMaterialUI;
  let materials;
  const captureRegion = globalThis.AnnotationCaptureRegion;
  const download = new BrowserDownloadDestination();
  const preview = globalThis.annotationPreview;
  let markersVisible = true;
  let sessionUrl = null;
  let lastSubmissionAddress = null;
  let lastSubmissionId = null;
  let capturing = false;
  let paused = false;
  let finishing = false;
  class InteractionMode {
    #current = "selection";
    get current() { return this.#current; }
    is(mode) { return this.#current === mode; }
    set(mode) { this.#current = mode; }
  }
  const interaction = new InteractionMode();
  let draft;
  let autoSubmit = false;
  let includeImages = true;
  let includeReact = true;
  let confirmBeforeSend = false;
  let toolbarExpanded = true;
  let modePanelOpen = false;
  let settingsOpen = false;
  let darkMode = true;
  let markerColor = "#3c82f7";
  let blockInteractions = true;
  let draftWrite = Promise.resolve();
  let loadingDraft = false;
  let draftConflict = false;
  let checkingDraft = false;
  let reviewedPages;
  let imageEditor = null;
  let commentEditor = null;
  const annotations = new Map();
  let selected = null;
  let hovered = null;
  let overlay = null;
  let notice = "";
  let noticeTimer;
  let animationFrame = 0;
  let activeResource = null;
  let activeClass = "";

  const { DocumentObject, DocumentObjectHost } = globalThis.AnnotationDocumentObjects;
  const ComponentStructure = globalThis.AnnotationComponentStructure;
  const PageDrawing = globalThis.AnnotationPageDrawing;
  const { LayoutCanvas, LayoutPanel } = globalThis.AnnotationLayout;
  let pickingLayoutTarget = false;
  const layoutCanvas = new LayoutCanvas({
    active: () => interaction.is("layout") && !paused && !finishing && !loadingDraft,
    change: (dirty) => { if (dirty) persistDraft(); render(); emitChange("workspace"); },
    capture: (target) => {
      const anchor = resolveTarget(target);
      if (!anchor.element) throw new Error("请选择页面元素");
      const resource = anchor.resources[0];
      const { x, y, width, height } = resource.observed.rect;
      return { target: resource, rect: { x: x + scrollX, y: y + scrollY, width, height } };
    },
  });
  const drawing = new PageDrawing(() => { persistDraft(); render(); emitChange("workspace"); });
  const structure = new ComponentStructure(render, (element) => {
    ensureEditable();
    if (selected) return false;
    interaction.set("selection");
    startComment(anchorFor(element, center(bounds(element))));
    return true;
  });

  class AnnotationWorkspace extends DocumentObject {
    get toolbar() { return toolbarCommands; }
    get selection() { return selection; }
    get feedback() { return feedback; }
    get structure() { return structure; }
    get layout() { return layout; }
    get drawing() { return drawing; }
    get images() { return images; }
    get settings() { return settings; }
    get session() { return session; }
  }

  class Toolbar extends DocumentObject {
    togglePause() { ensureEditable({ allowPaused: true }); togglePause(); }
    setPaused(active) {
      ensureEditable({ allowPaused: true });
      if (paused !== (active === true)) togglePause();
      return paused;
    }
    setDrawing(active) { ensureEditable(); setDrawing(active === true); }
    setLayout(active) {
      ensureEditable();
      if (active) resumeForMode();
      pickingLayoutTarget = false;
      interaction.set(active ? "layout" : "selection");
      hovered = null;
      render();
    }
    setStructure(active) {
      ensureEditable();
      if (active) resumeForMode();
      const target = selected?.elementHandles.get(selection.state?.resource.id);
      interaction.set(active ? "structure" : "selection");
      hovered = null;
      if (active && target?.isConnected) ComponentStructure.inspect(structure, target, reactInspection.inspect(target, false, true));
      else render();
    }
  }

  class Settings extends DocumentObject {
    get markersVisible() { return markersVisible; }
    get autoSubmit() { return autoSubmit; }
    get includeImages() { return includeImages; }
    get includeReact() { return includeReact; }
    get confirmBeforeSend() { return confirmBeforeSend; }
    showMarkers(visible) { markersVisible = visible === true; render(); }
  }

  class Session extends DocumentObject {
    get state() {
      return { active: Boolean(overlay), paused, capturing, mode: interaction.current, ready: Boolean(notes.latestScreenshot), url: location.href,
        rootId: draft?.rootId ?? null, appinfo: draft?.page?.appinfo ?? null, pages: draft?.pages ?? [], addresses: draft?.addresses ?? {} };
    }
    async flush() {
      const current = notes;
      await draftWrite;
      if (notes !== current || !draft || draft.writeFailed || draftConflict) throw new Error("草稿尚未保存");
      return true;
    }
    async save() {
      if (!draft || finishing || loadingDraft || capturing || imageEditor || interaction.is("region") || selected?.readingFiles) {
        throw new Error("当前无法保存页面反馈");
      }
      persistDraft();
      await draftWrite;
      await refreshDraft();
      if (!draft) throw new Error("草稿不可用");
      reviewedPages = draft.pages.map(({ url, version }) => [url, version]);
      const address = await finishSession(undefined, true);
      if (!address) throw new Error("当前草稿没有可保存的内容");
      return { address, rootId: address.rootId };
    }
    async submit(options = {}) {
      if (!draft || finishing || loadingDraft || capturing || imageEditor || interaction.is("region") || selected?.readingFiles) {
        throw new Error("当前无法提交页面反馈");
      }
      persistDraft();
      await draftWrite;
      await refreshDraft();
      if (!draft) throw new Error("草稿不可用");
      reviewedPages = draft.pages.map(({ url, version }) => [url, version]);
      const sharing = {
        images: typeof options?.images === "boolean" ? options.images : includeImages,
        react: typeof options?.react === "boolean" ? options.react : includeReact,
      };
      const address = await finishSession(sharing, true);
      if (!address) throw new Error("当前草稿没有可提交的内容");
      return { address, rootId: address.rootId, submissionId: lastSubmissionId };
    }
  }

  class Selection extends DocumentObject {
    get state() {
      const id = selected?.resources.some((entry) => entry.id === activeResource && entry.kind === "dom-element") ?
        activeResource : selected?.elementResourceId ?? selected?.resources.find(({ kind }) => kind === "viewport-point")?.id;
      const resource = selected?.resources.find((entry) => entry.id === id);
      if (!resource) return null;
      const connected = Boolean(selected.elementHandles.get(id)?.isConnected);
      return { resource: publicResource(resource), connected, location: connected ? "matched" :
        selected.locations?.get(id) === "ambiguous" ? "ambiguous" : resource.kind === "viewport-point" ? "point" : "missing" };
    }
    select(target) {
      const anchor = resolveTarget(target);
      if (selected) throw new Error("请先完成当前的标注操作");
      startComment(anchor);
      return feedback.active;
    }
  }

  class Layout extends DocumentObject {
    get canvas() { return layoutCanvas; }
    get state() {
      const subject = selection.state;
      const element = selected?.elementHandles.get(subject?.resource.id);
      if (!element?.isConnected) return null;
      return { target: subject.resource.id, bounds: bounds(element),
        siblingCount: element.parentElement?.children.length ?? 0,
        properties: Object.fromEntries(preview.layoutFields.map(([key]) => [key, preview.read(element, key)])) };
    }
    set(property, value) {
      ensureEditable();
      const state = this.state;
      if (!state || !preview.layoutFields.some(([key]) => key === property) || typeof value !== "string" ||
          !preview.valid(property, value)) throw new Error("无效的布局调整或页面目标");
      const from = selected.changes.find((change) => change.elementResourceId === state.target &&
        change.property === property && !change.className)?.from ?? state.properties[property];
      recordProperty(state.target, "", property, from, value.trim());
      return this.state;
    }

    move(offset) {
      ensureEditable();
      const state = this.state;
      if (!state || !Number.isFinite(offset?.x) || !Number.isFinite(offset?.y)) throw new Error("无效的目标位移");
      return this.set("translate", `${offset.x}px ${offset.y}px`);
    }

    order(index) {
      ensureEditable();
      const subject = this.state;
      const element = selected?.elementHandles.get(subject?.target);
      const parent = element?.parentElement;
      if (!parent || !/flex|grid/.test(preview.read(parent, "display")) || !Number.isInteger(index) ||
          index < 0 || index >= parent.children.length) throw new Error("重排需要 Flex 或 Grid 容器中的有效位置");
      const original = [...parent.children];
      const siblings = original.filter((sibling) => sibling !== element);
      siblings.splice(index, 0, element);
      const changes = original.map((sibling) => ({ sibling, from: preview.read(sibling, "order"), to: String(siblings.indexOf(sibling)) }));
      for (const { sibling, from, to } of changes) {
        const existing = [...selected.elementHandles].find(([, node]) => node === sibling)?.[0];
        const id = existing ?? String(++selected.lastMaterial);
        if (!existing) {
          selected.resources.push(elementResource(sibling, id));
          selected.elementHandles.set(id, sibling);
        }
        const previous = selected.changes.find((change) => change.elementResourceId === id && change.property === "order" && !change.className);
        recordProperty(id, "", "order", previous?.from ?? from, to, false);
      }
      syncPreview();
      persistDraft();
      renderResources();
      return this.state;
    }
  }

  class Images extends DocumentObject {
    get result() { return captureResult(); }
    get items() { return notes.screenshots.map(publicResource); }
    get active() { return imageEditor; }
    async capture(region) {
      await captureScreenshot(region);
      const result = captureResult();
      if (!result) throw new Error("截图失败或未生成截图");
      return result;
    }
    open(id) {
      ensureEditable();
      const screenshot = notes.screenshot(id);
      if (!screenshot) throw new Error("找不到这张截图");
      return editImage(screenshot, screenshot.name, (result) => {
        notes.reviewScreenshot(id, result);
        renderScreenshots();
        setNotice("截图编辑已保存到页面反馈");
      }, () => overlay.gallery.querySelector(`[data-screenshot="${id}"]`)?.focus(), emitCaptureResult);
    }
  }

  class Feedback extends DocumentObject {
    async format() {
      if (!draft || finishing || loadingDraft || selected?.readingFiles) throw new Error("当前无法格式化反馈");
      const current = notes;
      persistDraft();
      await draftWrite;
      if (notes !== current) throw new Error("当前文档已变化");
      return materials.formatPageDraft(draft.id, draft.page?.version, draftContents());
    }
    get active() { return selected ? this.get(selected.id) : null; }
    list() { return [...notes.values()].map((note) => serialize(note)); }
    get(id) {
      if (!notes.has(id)) return null;
      if (!annotations.has(id)) annotations.set(id, new PageAnnotation(id));
      return annotations.get(id);
    }
    add(target, comment) {
      ensureEditable();
      const anchor = resolveTarget(target);
      captureReactForSelected(anchor, anchor.elementResourceId);
      const note = notes.save(anchor, cleanComment(comment));
      invalidate();
      return this.get(note.id);
    }
  }

  class PageAnnotation extends DocumentObject {
    #id;

    constructor(id) { super(); this.#id = id; }
    get id() { return this.#id; }
    get state() { return serialize(notes.get(this.#id)); }
    get editor() { return selected?.id === this.#id ? commentEditor : null; }

    open() {
      ensureEditable();
      if (selected && selected.id !== this.#id) throw new Error("请先完成当前的标注操作");
      if (!selected) openEditor(notes.get(this.#id));
      return commentEditor;
    }

    update(comment) {
      ensureEditable();
      if (this.editor) throw new Error("请先完成当前的标注操作");
      const note = notes.save(notes.get(this.#id), cleanComment(comment));
      invalidate();
      return serialize(note);
    }

    remove() {
      ensureEditable();
      forgetAnnotation(this.#id);
      if (this.editor) dismissEditor();
      else syncPreview();
      invalidate();
      return true;
    }
  }

  class CommentEditor extends DocumentObject {
    get state() {
      return { comment: overlay.input.value, pending: selected.pending, canSave: Boolean(canSaveComment()),
        resources: selected.resources.map(publicResource), styleChanges: selected.changes, activeResourceId: activeResource };
    }

    get activeImage() { return imageEditor; }

    setComment(comment) {
      ensureEditable();
      if (typeof comment !== "string" || comment.length > overlay.input.maxLength) throw new Error("评论最多 2000 字");
      overlay.input.value = comment;
      persistDraft();
      render();
    }

    save() { ensureEditable({ allowPaused: true }); return Boolean(saveEditor()); }
    cancel() { ensureEditable(); dismissEditor(); render(); }

    openImage(id) {
      ensureEditable();
      const entry = selected.resources.find((resource) => resource.id === id && resource.kind === "image" && !resource.target);
      if (!entry) throw new Error("找不到可编辑的图片");
      activeResource = entry.id;
      activeClass = "";
      overlay.resourceNote.hidden = true;
      overlay.editor.classList.add("compact");
      editResourceImage(entry);
      return imageEditor;
    }
  }

  const toolbarCommands = new Toolbar();
  const selection = new Selection();
  const feedback = new Feedback();
  const layout = new Layout();
  const images = new Images();
  const settings = new Settings();
  const session = new Session();
  const objectHost = new DocumentObjectHost(new AnnotationWorkspace(), reconcileUrl);

  function deliveryPolicy() {
    return { react: includeReact, images: includeImages };
  }

  function applySettings(next) {
    if (!next) return;
    if (typeof next.autoSubmit === "boolean") autoSubmit = next.autoSubmit;
    if (typeof next.includeImages === "boolean") includeImages = next.includeImages;
    if (typeof next.includeReact === "boolean") includeReact = next.includeReact;
    if (typeof next.confirmBeforeSend === "boolean") confirmBeforeSend = next.confirmBeforeSend;
  }

  globalThis.annotationAllController = { activate, toggle };
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type === "annotation.captureState") {
      reply({ capturing: capturing && sessionUrl === location.href, url: location.href });
    }
    if (message?.type === "annotation.draftSubmitted") void refreshDraft();
    if (message?.type === "annotation.settings" && message.settings) {
      applySettings(message.settings);
      render();
    }
    if (message?.type === "annotation.autoSubmit") {
      autoSubmit = message.enabled === true;
      render();
    }
  });

  function toggle() {
    reconcileUrl();
    if (overlay) {
      if (draftConflict && !loadingDraft && !finishing) void recoverDraft();
      else if (!draft && !loadingDraft && !finishing) void loadDraft();
      else if (!capturing && !imageEditor) togglePause();
      return;
    }
    sessionUrl = location.href;
    materials = new BrowserLibrary(chrome.runtime);
    void materials.settings().then((loaded) => { applySettings(loaded); render(); }).catch(() => {});
    overlay = createOverlay();
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onGeometryChange, true);
    window.addEventListener("resize", onGeometryChange);
    window.addEventListener("popstate", onGeometryChange);
    window.addEventListener("hashchange", onGeometryChange);
    window.addEventListener("focus", refreshDraft);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) void refreshDraft(); });
    void loadDraft();
  }

  function activate() {
    if (!overlay) toggle();
  }

  function reconcileUrl() {
    if (!sessionUrl || sessionUrl === location.href) return;
    sessionUrl = location.href;
    resetSession();
    void loadDraft();
  }

  function resetSession() {
    releaseSessionObjects();
    ComponentStructure.reset(structure);
    interaction.set("selection");
    pickingLayoutTarget = false;
    LayoutCanvas.restore(layoutCanvas);
    PageDrawing.restore(drawing);
    paused = false;
    draft = undefined;
    draftConflict = false;
    preview.restore();
    selected = hovered = null;
    notes = new globalThis.AnnotationAllSession();
    markersVisible = true;
    if (overlay) {
      overlay.chromeShell.closeDialogs();
      overlay.libraryPicker.close();
      renderScreenshots();
    }
  }

  async function recoverDraft() {
    const current = notes;
    const previous = draft;
    try {
      await draftWrite;
      const next = await materials.pageDraft();
      if (notes !== current) return;
      if (next.id !== previous.id && (!next.page || next.page.version === previous.page?.version)) {
        draft = next;
        draftConflict = false;
        persistDraft();
        setNotice("已接续新草稿，当前编辑仍保留");
        render();
      } else {
        setNotice("此页面的草稿已在另一标签页更新；请在原标签页继续编辑");
        render();
      }
    } catch (error) {
      if (notes === current) { setNotice(error.message); render(); }
    }
  }

  async function refreshDraft() {
    if (checkingDraft || !draft || loadingDraft || finishing || capturing || imageEditor) return;
    reconcileUrl();
    const previous = draft;
    if (!previous) return;
    checkingDraft = true;
    try {
      const queued = draftWrite;
      await queued;
      const next = await materials.pageDraft();
      if (draft !== previous || draftWrite !== queued || finishing || capturing || imageEditor) return;
      if (!draftConflict && !previous.writeFailed && (next.id !== previous.id || next.page?.version !== previous.page?.version)) {
        const wasPaused = paused;
        resetSession();
        paused = wasPaused;
        await loadDraft(next);
      } else {
        Object.assign(previous, next);
        render();
      }
    } catch (error) {
      if (draft === previous) { setNotice(error.message); render(); }
    } finally {
      checkingDraft = false;
    }
  }

  async function loadDraft(snapshot) {
    const current = notes;
    loadingDraft = true;
    render();
    try {
      await draftWrite;
      const view = snapshot ?? await materials.pageDraft();
      if (notes !== current) return;
      draft = view;
      if (!view.page) return;
      for (const note of view.page.annotations) restoreNote(note);
      for (const screenshot of view.page.screenshots) notes.addScreenshot(screenshot);
      PageDrawing.restore(drawing, view.page.strokes);
      LayoutCanvas.restore(layoutCanvas, view.page.layout);
      renderScreenshots();
      syncPreview();
      if (view.page.composer) {
        const { note, pending } = view.page.composer;
        const composer = restoreAnchor(note);
        if (!notes.has(note.id)) notes.save(composer, note.comment, restoredMarker(note));
        openEditor(notes.get(note.id), pending);
        selected.resources = note.resources;
        selected.changes = note.styleChanges;
        selected.lastMaterial = note.lastMaterial;
        selected.elementHandles = composer.elementHandles;
        selected.locations = composer.locations;
        selected.resourceMarkerOrigins = composer.resourceMarkerOrigins;
        overlay.input.value = note.comment;
        renderResources();
        syncPreview();
      }
    } catch (error) {
      if (notes === current) setNotice(error.message);
    } finally {
      if (notes === current) {
        loadingDraft = false;
        render();
      }
    }
  }

  function restoreNote(note) {
    notes.save(restoreAnchor(note), note.comment, restoredMarker(note));
  }

  function restoredMarker(note) {
    const marker = note.markers.find(({ primary }) => primary) ?? note.markers[0];
    return { point: marker?.point ?? note.point ?? { x: 14, y: 14 }, label: note.label };
  }

  function restoreAnchor(note) {
    const elementHandles = new Map();
    const locations = new Map();
    for (const resource of note.resources) {
      if (resource.kind !== "dom-element" || resource.target) continue;
      const selector = resource.locators.find(({ strategy }) => strategy === "css")?.value;
      try {
        const { status, element } = ElementLocator.find(selector);
        locations.set(resource.id, status);
        if (!element) continue;
        const text = (element.innerText || element.textContent || "").trim().slice(0, 240);
        if (resource.observed.tag !== element.localName || (resource.observed.textExcerpt && resource.observed.textExcerpt !== text)) {
          locations.set(resource.id, "ambiguous");
        } else elementHandles.set(resource.id, element);
      } catch { /* A saved locator may no longer match. */ }
    }
    const location = note.resources.find(({ kind, target }) => !target && ["dom-element", "viewport-point"].includes(kind));
    const point = note.point ?? restoredMarker(note).point;
    const element = elementHandles.get(location?.id) ?? null;
    const rect = element && bounds(element);
    const resourceMarkerOrigins = new Map(note.markers.filter(({ resourceId, primary }) => resourceId && !primary)
      .map(({ resourceId, point }) => [resourceId, point]));
    return { resourceId: note.id, capturePoint: point, element, elementHandles, locations, resourceMarkerOrigins,
      kind: location?.kind === "dom-element" ? "element" : "point",
      elementResourceId: location?.kind === "dom-element" ? location.id : undefined,
      pagePoint: { x: point.x + (draft.page.viewport.scrollX ?? 0), y: point.y + (draft.page.viewport.scrollY ?? 0) },
      offset: rect && { x: rect.width ? (point.x - rect.x) / rect.width : 0.5, y: rect.height ? (point.y - rect.y) / rect.height : 0.5 },
      text: location?.observed?.textExcerpt,
      resources: note.resources, changes: note.styleChanges, lastMaterial: note.lastMaterial,
    };
  }

  function persistDraft() {
    if (!draft || draftConflict || loadingDraft || finishing || sessionUrl !== location.href) return;
    const current = notes;
    const view = draft;
    const snapshot = structuredClone(draftContents());
    draftWrite = draftWrite.then(async () => {
      if (view.conflict) return;
      const next = await materials.updatePageDraft(view.id, view.page?.version, snapshot);
      Object.assign(view, next);
      view.writeFailed = false;
      if (draft === view && overlay) {
        // Persisted addresses belong to PageResources. Autosave never edits live text or its selection.
        if (selected) renderResources();
        render();
      }
    }).catch((error) => {
      view.writeFailed = true;
      if (error.code === "VERSION_CONFLICT") {
        view.conflict = true;
        if (draft === view) draftConflict = true;
      }
      if (notes === current) { setNotice(error.message); render(); }
    });
  }

  function releaseSessionObjects() {
    imageEditor?.cancel();
    if (commentEditor) objectHost.release(commentEditor);
    commentEditor = null;
    for (const annotation of annotations.values()) objectHost.release(annotation);
    annotations.clear();
  }

  function forgetAnnotation(id) {
    notes.remove(id);
    if (annotations.has(id)) objectHost.release(annotations.get(id));
    annotations.delete(id);
  }

  function ensureEditable({ allowPaused = false } = {}) {
    if (!overlay) throw new Error("请先使用扩展图标开启标注");
    if (!draft || loadingDraft || capturing || imageEditor || (paused && !allowPaused) || interaction.is("region") || finishing || selected?.readingFiles) {
      throw new Error("请先完成当前的标注操作");
    }
  }

  function cleanComment(comment) {
    if (typeof comment !== "string" || !comment.trim() || comment.length > 2000) {
      throw new Error("请输入 1–2000 字的评论");
    }
    return comment;
  }

  function invalidate() {
    persistDraft();
    setNotice("");
    render();
    emitChange("workspace");
  }

  function setNotice(message) {
    clearTimeout(noticeTimer);
    notice = message;
    if (message) noticeTimer = setTimeout(() => {
      notice = "";
      render();
    }, 2000);
  }

  function pointInViewport(x, y) {
    return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 &&
      x < innerWidth && y < innerHeight;
  }

  function bounds(element) {
    let { x, y, width, height } = element.getBoundingClientRect();
    for (let view = element.ownerDocument.defaultView; view?.frameElement; view = view.parent) {
      const frame = view.frameElement;
      const rect = frame.getBoundingClientRect();
      const scaleX = rect.width / (frame.offsetWidth || rect.width || 1);
      const scaleY = rect.height / (frame.offsetHeight || rect.height || 1);
      x = rect.x + (frame.clientLeft + x) * scaleX;
      y = rect.y + (frame.clientTop + y) * scaleY;
      width *= scaleX;
      height *= scaleY;
    }
    return { x, y, width, height };
  }

  function center(rect) {
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }

  function selectorFor(element) {
    const root = element.getRootNode();
    const segments = [];
    for (let node = element; node; node = node.parentElement) {
      const id = node.id && "#" + CSS.escape(node.id);
      if (id && root.querySelectorAll(id).length === 1) {
        segments.unshift(id);
        break;
      }
      const siblings = Array.from(node.parentNode.children).filter((child) => child.localName === node.localName);
      const tag = CSS.escape(node.localName);
      segments.unshift(siblings.length > 1 ? tag + ":nth-of-type(" + (siblings.indexOf(node) + 1) + ")" : tag);
    }
    const selector = segments.join(" > ");
    if (root.host) return selectorFor(root.host) + " >>> " + selector;
    const frame = element.ownerDocument.defaultView?.frameElement;
    return frame ? selectorFor(frame) + " ::frame " + selector : selector;
  }

  class ElementLocator {
    static find(path) {
      let root = document;
      let element;
      const parts = path.split(/ (>>>|::frame) /);
      for (let index = 0; index < parts.length; index += 2) {
        const matches = root?.querySelectorAll(parts[index]);
        if (matches?.length !== 1 || matches[0] === overlay.host) {
          return { status: matches?.length > 1 ? "ambiguous" : "missing" };
        }
        element = matches[0];
        root = parts[index + 1] === "::frame" ? element.contentDocument : element.shadowRoot;
      }
      return { status: "matched", element };
    }
  }

  function anchorFor(element, point) {
    if (!element || element === document.body || element === document.documentElement) {
      const pagePoint = { x: point.x + scrollX, y: point.y + scrollY };
      return { resourceId: resourceId(), kind: "point", element: null, pagePoint, capturePoint: point,
        lastMaterial: 1, resources: [{ id: "1", kind: "viewport-point", url: location.href, point, scroll: { x: scrollX, y: scrollY } }] };

    }

    const rect = bounds(element);
    const resource = elementResource(element, "1", rect);
    return {
      resourceId: resourceId(),
      capturePoint: point,
      resources: [resource],
      lastMaterial: 1,
      elementResourceId: resource.id,
      elementHandles: new Map([[resource.id, element]]),
      kind: "element",
      element,
      text: resource.observed.textExcerpt || resource.observed.accessibleName || "",
      offset: {
        x: rect.width ? (point.x - rect.x) / rect.width : 0.5,
        y: rect.height ? (point.y - rect.y) / rect.height : 0.5,
      },
    };
  }


  function elementResource(element, id, rect = bounds(element)) {
    const root = element.getRootNode();
    const component = reactInspection.inspect(element)?.summary;
    const style = getComputedStyle(element);
    const locators = [];
    if (element.id && root.querySelectorAll("#" + CSS.escape(element.id)).length === 1) {
      locators.push({ strategy: "id", value: element.id });
    }
    locators.push({ strategy: "css", value: selectorFor(element) });
    return {
      id, kind: "dom-element", url: location.href, frame: element.ownerDocument === document ? "top" : element.ownerDocument.URL,
      capturedAt: new Date().toISOString(), locators,
      ...(component && { component }),
      details: elementDetails(element, style),
      observed: {
        tag: element.localName, rect, previewColor: style.color,
        previewBackground: style.backgroundColor === "rgba(0, 0, 0, 0)" ? undefined : style.backgroundColor,
        accessibleName: element.getAttribute("aria-label")?.slice(0, 240) || undefined,
        textExcerpt: (element.innerText || element.textContent || "").trim().slice(0, 240) || undefined,
      },
    };
  }

  function elementDetails(element, style = getComputedStyle(element)) {
    const properties = {};
    const computedStyle = {};
    const owner = element.ownerDocument;
    const baseline = owner.createElementNS(element.namespaceURI, element.localName);
    for (const name of ["value", "checked", "selected", "disabled", "readOnly", "multiple", "indeterminate", "open", "hidden", "tabIndex", "scrollTop", "scrollLeft", "clientWidth", "clientHeight", "scrollWidth", "scrollHeight"]) {
      const value = element[name];
      if (["string", "boolean", "number"].includes(typeof value) && value !== baseline[name]) properties[name] = value;
    }
    const host = owner.createElement("div");
    host.style.cssText = "all: initial !important; position: fixed !important; opacity: 0 !important; pointer-events: none !important; z-index: -2147483648 !important;";
    host.setAttribute("aria-hidden", "true");
    host.attachShadow({ mode: "closed" }).append(baseline);
    owner.documentElement.append(host);
    try {
      const baselineStyle = owner.defaultView.getComputedStyle(baseline);
      for (const name of style) {
        const value = style.getPropertyValue(name).trim();
        if (value && value !== baselineStyle.getPropertyValue(name).trim()) computedStyle[name] = value;
      }
    } finally {
      host.remove();
    }
    return {
      capturedAt: new Date().toISOString(),
      classes: [...element.classList],
      attributes: Object.fromEntries([...element.attributes].map(({ name, value }) => [name, value])),
      inlineStyle: element.getAttribute("style") ?? "",
      computedStyle,
      properties,
    };
  }

  function geometry(anchor) {
    if (anchor.kind === "point") {
      return { point: { x: anchor.pagePoint.x - scrollX, y: anchor.pagePoint.y - scrollY }, rect: null };
    }
    if (!anchor.element?.isConnected || !anchor.element.getClientRects().length) {
      return { point: null, rect: null };
    }
    const rect = bounds(anchor.element);
    if (!rect.width || !rect.height) return { point: null, rect: null };
    return { rect, point: { x: rect.x + anchor.offset.x * rect.width, y: rect.y + anchor.offset.y * rect.height } };
  }

  function publicResource({ dataUrl, previewDataUrl, capture, imageReview, ...entry }) {
    return imageReview ? { ...entry, imageReview: {
      ...imageReview,
      attachments: imageReview.attachments.map(publicResource),
    } } : entry;
  }

  function serialize(anchor, includeFiles = false) {
    const resources = includeFiles ? anchor.resources : anchor.resources.map(publicResource);
    return {
      id: anchor.id,
      label: anchor.label,
      comment: anchor.comment,
      styleChanges: anchor.changes ?? [],
      resources,
      lastMaterial: anchor.lastMaterial,
      ...geometry(anchor),
    };
  }

  function elementAt(x, y) {
    const host = overlay?.host;
    host?.setAttribute("data-annotation-hit-test", "");
    try {
      let element = document.elementFromPoint(x, y);
      while (element) {
        let nested;
        if (element.shadowRoot) nested = element.shadowRoot.elementFromPoint(x, y);
        else if (element.localName === "iframe" && element.contentDocument) {
          const rect = element.getBoundingClientRect();
          if (!rect.width || !rect.height) break;
          x = (x - rect.x) * element.offsetWidth / rect.width - element.clientLeft;
          y = (y - rect.y) * element.offsetHeight / rect.height - element.clientTop;
          nested = element.contentDocument.elementFromPoint(x, y);
          if (nested === element.contentDocument.body || nested === element.contentDocument.documentElement) break;
        }
        if (!nested || nested === element) break;
        element = nested;
      }
      return element;
    } finally {
      host?.removeAttribute("data-annotation-hit-test");
    }
  }

  function resolveTarget(target) {
    ensureEditable();
    if (typeof target === "string" && target.trim()) {
      const { element } = ElementLocator.find(target);
      if (!element) throw new Error("选择器必须匹配唯一的页面元素");
      const point = center(bounds(element));
      if (!pointInViewport(point.x, point.y)) throw new Error("目标中心不在当前视口");
      return anchorFor(element, point);
    }
    if (target && pointInViewport(target.x, target.y)) {
      const element = elementAt(target.x, target.y);
      if (element === overlay.host) throw new Error("请指定网页内的目标");
      return anchorFor(element, target);
    }
    throw new Error("请传入唯一选择器或视口坐标");
  }

  function onPointerMove(event) {
    reconcileUrl();
    if (capturing || imageEditor || loadingDraft) return;
    const target = elementAt(event.clientX, event.clientY);
    const next = !target || target === document.body || target === document.documentElement ? null : target;
    if (next !== hovered && interaction.is("structure")) ComponentStructure.hover(structure, next && reactInspection.inspect(next)?.summary.name);
    hovered = next;
    scheduleRender();
  }

  function onPageClick(event) {
    reconcileUrl();
    if (!event.isTrusted || event.button !== 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (capturing || !draft || loadingDraft) return;
    const element = elementAt(event.clientX, event.clientY);
    if (interaction.is("layout")) {
      if (!pickingLayoutTarget) return;
      try {
        layoutCanvas.importElement({ x: event.clientX, y: event.clientY });
        pickingLayoutTarget = false;
        hovered = null;
        setNotice("");
      } catch (error) { setNotice(error.message); }
      render();
      return;
    }
    if (interaction.is("structure")) {
      if (!element || element === document.body || element === document.documentElement) return;
      hovered = null;
      ComponentStructure.inspect(structure, element, reactInspection.inspect(element, false, true));
      return;
    }
    if (selected) {
      if (!element || element === document.body || element === document.documentElement) return;
      hovered = null;
      setNotice("");
      const resource = elementResource(element, String(++selected.lastMaterial));
      selected.elementHandles.set(resource.id, element);
      selected.resourceMarkerOrigins.set(resource.id, { x: event.clientX + 12, y: event.clientY - 12 });
      appendResources(selected, [resource], resourceSelection());
      captureReactForSelected(selected, resource.id);
      persistDraft();
      renderResources();
      return;
    }
    startComment(anchorFor(element, { x: event.clientX, y: event.clientY }));
  }

  function togglePause() {
    if (capturing || imageEditor || finishing) return;
    if (!paused) interaction.set("selection");
    hovered = null;
    paused = !paused;
    setNotice("");
    if (paused) preview.restore();
    else syncPreview();
    render();
    overlay.chromeShell.focusControl("pause");
  }

  function resumeForMode() {
    if (!paused) return;
    paused = false;
    syncPreview();
  }

  async function openDraftOverview(sharing) {
    if (!draft || finishing || loadingDraft || selected?.readingFiles) return;
    persistDraft();
    await draftWrite;
    await refreshDraft();
    reviewedPages = draft.pages.map(({ url, version }) => [url, version]);
    overlay.chromeShell.openShare(sharing);
  }

  async function sendFeedback() {
    if (!draft || finishing || loadingDraft || capturing || imageEditor || interaction.is("region") || selected?.readingFiles) return;
    if (confirmBeforeSend) return openDraftOverview(true);
    persistDraft();
    await draftWrite;
    await refreshDraft();
    if (!draft) return;
    reviewedPages = draft.pages.map(({ url, version }) => [url, version]);
    return finishSession(deliveryPolicy(), true);
  }

  async function finishSession(sharing, reviewed = false) {
    if (!draft || loadingDraft || capturing || imageEditor || interaction.is("region") || finishing) return;
    if (selected?.readingFiles) return;
    if (!reviewed) return openDraftOverview(Boolean(sharing));
    if (selected && canSaveComment() && !commentEditor.save()) return;
    if (selected) dismissEditor();
    return submitFeedback(sharing ?? (autoSubmit ? deliveryPolicy() : undefined));
  }

  async function copyFeedback() {
    if (!draft || finishing || loadingDraft || selected?.readingFiles) return;
    if (!navigator.clipboard?.write && !navigator.clipboard?.writeText) {
      setNotice("此网页无法访问剪贴板，请使用 HTTPS 或本机回环地址");
      render();
      return;
    }
    let local = false;
    const markdown = (async () => {
      const current = notes;
      persistDraft();
      await draftWrite;
      if (notes !== current) throw new Error("当前文档已变化");
      const result = await materials.copyPageDraft(draft.id, draft.page?.version, draftContents());
      local = result.local === true;
      return local ? result.markdown : result;
    })();
    try {
      if (navigator.clipboard?.write && typeof ClipboardItem === "function") {
        const clipboardWrite = navigator.clipboard.write([new ClipboardItem({ "text/plain": markdown.then((text) =>
          new Blob([text], { type: "text/plain" })) })]);
        await Promise.all([markdown, clipboardWrite]);
      } else await navigator.clipboard.writeText(await markdown);
      setNotice(local ? "已复制本地 Markdown（不含附件链接）" : "已复制反馈 Markdown");
    } catch (error) {
      setNotice(error.message?.startsWith("资源上传失败") ? error.message : `无法复制反馈：${error.message}`);
    }
    render();
  }

  async function submitFeedback(sharing) {
    const current = notes;
    let saved = null;
    let persistDraftAfterReplay = false;
    finishing = true;
    render();
    try {
      await draftWrite;
      if (notes !== current) return;
      if (current.hasContents || draft.hasContents || drawing.state.strokes.length || layoutCanvas.state.items.length) {
        const receipt = await materials.submitPageDraft(draft.id, draft.page?.version, pageContents(), sharing, reviewedPages);
        if (notes !== current) return;
        saved = receipt.value;
        if (receipt.replayed) {
          draft = saved.draft;
          lastSubmissionAddress = saved.address;
          saved = null;
          persistDraftAfterReplay = true;
          throw new Error("上一次提交已确认，当前修改已转入新草稿，可以再次提交");
        }
      }
      if (saved) {
        resetSession();
        draft = saved.draft;
        lastSubmissionAddress = saved.address;
        lastSubmissionId = saved.submissionId ?? null;
      }
      if (saved) setNotice(sharing ? `已保存并排队发送：${saved.submissionId}` : `已保存 ${addressKey(saved.address)}，可以继续添加内容`);
      return lastSubmissionAddress;
    } catch (error) {
      if (notes === current) {
        if (error.code === "VERSION_CONFLICT") draftConflict = true;
        setNotice(error.message);
      }
    } finally {
      finishing = false;
      if (persistDraftAfterReplay) persistDraft();
      render();
      if (saved) overlay.chromeShell.focusControl("pause");
      else if (notes === current) overlay.chromeShell.focusControl(paused ? "finish" : "pause");
    }
  }

  function onKeyDown(event) {
    if (event.key !== "Escape" || capturing || imageEditor || overlay.chromeShell.isDialogOpen() || paused || finishing) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (interaction.is("region")) {
      interaction.set("selection");
      overlay.chromeShell.focusControl("pause");
      render();
    } else if (interaction.is("drawing")) {
      setDrawing(false);
      overlay.chromeShell.focusControl("drawing");
    } else if (interaction.is("layout")) {
      if (pickingLayoutTarget) { pickingLayoutTarget = false; hovered = null; setNotice(""); render(); }
      else { toolbarCommands.setLayout(false); overlay.chromeShell.focusControl("layout"); }
    } else if (interaction.is("structure")) {
      interaction.set("selection");
      render();
      overlay.chromeShell.focusControl("structure");
    } else if (selected) {
      dismissEditor();
      render();
    } else togglePause();
  }

  function onGeometryChange() {
    reconcileUrl();
    scheduleRender();
  }

  function scheduleRender() {
    if (animationFrame) return;
    animationFrame = requestAnimationFrame(() => {
      animationFrame = 0;
      render();
    });
  }

  function syncPreview() {
    if (!paused) preview.sync(notes.values(), selected);
  }

  function startComment(anchor) {
    const note = notes.save(anchor, "");
    openEditor(note, true);
    captureReactForSelected(selected, selected.elementResourceId);
    renderResources();
    persistDraft();
    emitChange("workspace");
  }

  function openEditor(anchor, pending = false) {
    if (selected) dismissEditor();
    commentEditor = new CommentEditor();
    selected = { ...anchor, changes: [...(anchor.changes ?? [])],
      resources: [...anchor.resources], elementHandles: new Map(anchor.elementHandles),
      resourceMarkerOrigins: new Map(anchor.resourceMarkerOrigins), pending };
    activeResource = selected.elementResourceId ?? selected.resources.find(({ kind, target }) => kind === "dom-element" && !target)?.id ?? null;
    activeClass = "";
    hovered = null;
    overlay.editorPosition = null;
    overlay.editor.style.removeProperty("width");
    overlay.editor.style.removeProperty("height");
    overlay.input.value = anchor.comment ?? "";
    if (pending && anchor.element) overlay.input.value = materialMention(selected.resources[0]) + " ";
    overlay.deleteNote.hidden = pending;
    overlay.editor.classList.toggle("compact", !selected.changes.length);
    overlay.resourceNote.hidden = true;
    overlay.libraryPicker.close();
    buildProperties();
    renderResources();
    setNotice("");
    render();
    overlay.input.focus();
    overlay.input.setSelectionRange(overlay.input.value.length, overlay.input.value.length);
  }

  function dismissEditor() {
    if (selected?.pending) forgetAnnotation(selected.id);
    if (commentEditor) objectHost.release(commentEditor);
    commentEditor = null;
    selected = null;
    activeResource = null;
    activeClass = "";
    overlay.editor.hidden = true;
    syncPreview();
    persistDraft();
  }

  function canSaveComment() {
    return selected && !selected.readingFiles && (!selected.pending || references.hasComment(overlay.input.value) ||
      selected.changes.length || selected.resources.some(({ kind, target }) => target || (kind !== "dom-element" && kind !== "viewport-point")));
  }

  function saveEditor() {
    if (!selected || selected.readingFiles) return;
    try {
      const comment = overlay.input.value;
      if (!canSaveComment()) {
        throw new Error("请添加评论、调整样式或添加资料");
      }
      captureReactForSelected(selected, selected.elementResourceId);
      const { readingFiles, resourceSelection, pending, ...anchor } = selected;
      notes.save(anchor, comment);
      selected.pending = false;
      dismissEditor();
      invalidate();
      return true;
    } catch (error) {
      setNotice(error.message);
      render();
    }
  }

  function recordProperty(id, className, property, from, to, apply = true) {
    const matches = (change) => change.property === property && change.elementResourceId === id &&
      (change.className ?? "") === className;
    const changes = selected.changes.filter((change) => !matches(change));
    if (to !== from) {
      changes.push({ property, from, to, elementResourceId: id, ...(className && { className }) });
    }
    selected.changes = changes;
    if (!apply) return;
    syncPreview();
    persistDraft();
    render();
  }

  function colorHex(value) {
    if (/^#[a-f0-9]{6}$/i.test(value)) return value;
    const rgb = value.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    return rgb ? "#" + rgb.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, "0")).join("") : "#000000";
  }

  function buildProperties() {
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
    if (!classes.includes(activeClass)) activeClass = "";
    styleScope.value = activeClass;
    if (!available) {
      properties.append(node("p", "resource-unavailable", "当前页面已找不到这个元素"));
      return;
    }
    for (const [property, label] of preview.fields) {
      if ((activeClass && property === "text") || !preview.supported(element, property)) continue;
      const previous = selected.changes.find((change) => change.property === property &&
        change.elementResourceId === activeResource && (change.className ?? "") === activeClass);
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
        recordProperty(activeResource, activeClass, property, from, value);
        if (swatch) swatch.value = colorHex(preview.read(element, property));
      }
      input.addEventListener("input", commit);
      field.append(input);
      row.append(caption, reset, field);
      properties.append(row);
    }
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

  function resizeHandle(panel) {
    const handle = node("button", "resize-handle");
    handle.type = "button";
    handle.setAttribute("aria-label", "调整评论卡大小");
    handle.title = "调整评论卡大小";
    let start = null;
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const rect = panel.getBoundingClientRect();
      overlay.editorPosition = { x: rect.x, y: rect.y };
      start = { x: event.clientX, y: event.clientY, width: rect.width, height: rect.height };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", (event) => {
      if (!start) return;
      const width = innerWidth - 24;
      const height = innerHeight - 24;
      panel.style.width = Math.min(width, Math.max(230, start.width + event.clientX - start.x)) + "px";
      panel.style.height = Math.min(height, Math.max(100, start.height + event.clientY - start.y)) + "px";
      render();
    });
    handle.addEventListener("lostpointercapture", () => { start = null; render(); });
    return handle;
  }

  function materialMention(entry) {
    return `[${entry.target ? addressKey(entry.target) : `.${entry.id}`}]`;
  }

  function resourceSelection() {
    const { value, selectionStart, selectionEnd } = overlay.input;
    return { value, start: selectionStart, end: selectionEnd };
  }

  function mentionInsertion(tags, selection) {
    const input = overlay.input;
    const { start, end } = selection?.value === input.value ? selection : resourceSelection();
    const prefix = start && !/\s/.test(input.value[start - 1]) ? " " : "";
    const text = prefix + tags + " ";
    return { start, end, text, fits: input.value.length + text.length - (end - start) <= input.maxLength };
  }

  function insertMentions(entries, selection) {
    if (!entries.length) return;
    const { start, end, text, fits } = mentionInsertion(entries.map(materialMention).join(" "), selection);
    if (!fits) {
      setNotice("正文已满，资料已添加，可缩短正文后补充引用");
      return;
    }
    overlay.input.setRangeText(text, start, end, "end");
  }

  function appendResources(editor, entries, selection) {
    const addressed = entries.map((entry) => entry.id ? entry : { ...entry, id: entry.target ? addressKey(entry.target) : String(++editor.lastMaterial) });
    for (const entry of addressed) if (!editor.resources.some(({ id }) => id === entry.id)) editor.resources.push(entry);
    insertMentions(addressed, selection);
    persistDraft();
    renderResources();
    overlay.input.focus();
  }

  function addLink(editor, url) {
    let entry = editor.resources.find((candidate) => candidate.kind === "http-link" && candidate.url === url);
    if (!entry) {
      entry = { id: String(++editor.lastMaterial), kind: "http-link", url };
      editor.resources.push(entry);
    }
    return entry;
  }

  function onCommentPaste(event) {
    if (!event.isTrusted || !selected) return;
    const clipboard = event.clipboardData;
    const images = [...clipboard.files].filter((file) => file.type.startsWith("image/"));
    if (images.length) {
      event.preventDefault();
      void addResourceFiles(images, resourceSelection());
      return;
    }
    const text = clipboard.getData("text/plain").trim();
    const url = !/\s/.test(text) && references.urlFor(text);
    if (!url) return;
    event.preventDefault();
    insertMentions([addLink(selected, url)], resourceSelection());
    renderResources();
  }

  async function addResourceFiles(chosen, selection) {
    const editor = selected;
    if (!editor || !chosen.length || editor.readingFiles) return;
    const existing = editor.resources.filter((entry) => entry.dataUrl);
    if (existing.length + chosen.length > 5 || chosen.some((file) => file.size > 2 * 1024 * 1024) ||
        [...existing, ...chosen].reduce((sum, file) => sum + (file.byteLength ?? file.size), 0) > 6 * 1024 * 1024) {
      setNotice("每条批注最多 5 个文件，单个 2 MiB，合计 6 MiB");
      render();
      return;
    }
    editor.readingFiles = true;
    setNotice("");
    render();
    try {
      const entries = await Promise.all(chosen.map((file) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        const image = /^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(file.type);
        reader.onload = () => resolve({
          kind: image ? "image" : "file", name: file.name || "粘贴的图片",
          mimeType: file.type, byteLength: file.size, dataUrl: reader.result,
        });
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      })));
      if (selected === editor) {
        appendResources(editor, entries, selection);
      }
    } catch {
      if (selected === editor) setNotice("读取资料失败");
    } finally {
      editor.readingFiles = false;
      if (selected === editor) render();
    }
  }

  function captureReactForSelected(editor = selected, resourceId = editor?.elementResourceId) {
    if (!editor) return;
    if (!resourceId) return;
    const target = editor.elementHandles?.get(resourceId);
    if (!target?.isConnected) return;
    const inspection = reactInspection.inspect(target, true);
    editor.resources = editor.resources.map((entry) => entry.id === resourceId ? {
      ...entry, details: elementDetails(target),
      ...(inspection ? { component: inspection.summary, diagnostic: inspection.diagnostic } : { component: undefined, diagnostic: undefined }),
    } : entry);
    renderResources();
  }

  function previewElementDetails({ details }) {
    overlay.chromeShell.openDiagnostic("元素详细信息", JSON.stringify({ details }, null, 2));
  }

  function editResourceImage(entry) {
    const editor = selected;
    editImage(entry, "编辑图片资料 " + materialMention(entry), ({ dataUrl, review }) => {
      const edited = { ...entry, previewDataUrl: dataUrl, imageReview: review };
      editor.resources = editor.resources.map((resource) => resource.id === entry.id ? edited : resource);
    }, () => overlay.input.focus());
  }

  function editImage(entry, title, apply, restoreFocus, afterSave) {
    const leave = () => {
      objectHost.release(imageEditor);
      imageEditor = null;
      renderResources();
      render();
      restoreFocus();
    };
    imageEditor = globalThis.annotationImageEditor.open(overlay.root, {
      screenshot: { dataUrl: entry.dataUrl }, imageReview: entry.imageReview,
    }, {
      title,
      labelFor: (mark) => {
        const address = draft?.addresses?.[mark.resourceId];
        return address ? addressKey(address) : mark.id;
      },
      onSave(result) {
        apply(result);
        persistDraft();
        leave();
        afterSave?.();
      },
      onClose: leave,
    });
    render();
    return imageEditor;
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

  function removeResource(editor, entry) {
    editor.resources = editor.resources.filter(({ id }) => id !== entry.id);
    overlay.input.value = overlay.input.value.replaceAll(materialMention(entry), "");
    editor.elementHandles.delete(entry.id);
    editor.resourceMarkerOrigins.delete(entry.id);
    editor.changes = editor.changes.filter(({ elementResourceId }) => elementResourceId !== entry.id);
    persistDraft();
    syncPreview();
    if (activeResource === entry.id) {
      activeResource = null;
      activeClass = "";
      overlay.editor.classList.add("compact");
      overlay.resourceNote.hidden = true;
      buildProperties();
    }
    if (entry.id === editor.elementResourceId) {
      editor.element = null;
      editor.kind = "point";
      editor.text = null;
      editor.pagePoint = { x: editor.capturePoint.x + scrollX, y: editor.capturePoint.y + scrollY };
      editor.elementResourceId = null;
    }
    renderResources();
    overlay.input.focus();
  }

  function openResourceEditor(entry) {
    if (entry.target) {
      materials.openLibrary(entry.target).catch((error) => {
        setNotice(error.message);
        render();
      });
      return;
    }
    if (entry.kind === "image") return commentEditor.openImage(entry.id);
    activeResource = entry.id;
    activeClass = "";
    overlay.resourceNote.hidden = true;
    if (entry.kind === "dom-element") {
      overlay.editor.classList.remove("compact");
      buildProperties();
      renderResources();
      const field = overlay.properties.querySelector("input");
      if (field) field.focus();
      return;
    }
    overlay.editor.classList.add("compact");
    overlay.resourceNote.hidden = false;
    overlay.resourceNoteTitle.textContent = materialMention(entry) + " " + (entry.name || entry.url || "资料");
    overlay.resourceNoteInput.value = entry.note?.body ?? "";
    renderResources();
    overlay.resourceNoteInput.focus();
  }

  function renderResources() {
    const editor = selected;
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
    render();
  }

  function createRegionPicker() {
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
      interaction.set("selection");
      void captureScreenshot(box);
    });
    surface.addEventListener("lostpointercapture", () => { start = null; frame.hidden = true; });
    frame.hidden = true;
    return surface;
  }

  function beginRegion() {
    if (!canCapture()) return;
    interaction.set("region");
    hovered = null;
    setNotice("");
    render();
    overlay.regionPicker.focus();
  }

  function canCapture() {
    return overlay && !paused && !capturing && !imageEditor && !finishing && !selected?.readingFiles;
  }

  function setDrawing(active) {
    if (active) resumeForMode();
    interaction.set(active ? "drawing" : "selection");
    hovered = null;
    render();
  }

  function createOverlay() {
    const host = node("div", "annotation-all-overlay");
    const root = host.attachShadow({ mode: "closed" });
    const styles = new CSSStyleSheet();
    styles.replaceSync(globalThis.annotationOverlayStyles);
    root.adoptedStyleSheets = [styles];

    const picking = node("div", "picking");
    const ink = node("canvas", "page-ink");
    PageDrawing.mount(drawing, ink);
    picking.addEventListener("pointermove", onPointerMove);
    picking.addEventListener("pointerleave", () => { hovered = null; scheduleRender(); });
    picking.addEventListener("click", onPageClick);
    const outline = node("div", "outline");
    const hint = node("div", "hint");
    const markerLayer = node("div", "markers");
    const draftResources = node("div");
    draftResources.setAttribute("aria-hidden", "true");
    const regionPicker = createRegionPicker();
    const statusNotice = node("div", "notice");
    statusNotice.setAttribute("role", "status");
    const clearDraft = () => {
      if (selected) dismissEditor();
      for (const annotation of annotations.values()) objectHost.release(annotation);
      annotations.clear();
      notes.clearDraft();
      PageDrawing.restore(drawing);
      LayoutCanvas.restore(layoutCanvas);
      renderScreenshots();
      syncPreview();
      invalidate();
    };
    const chromeShell = new globalThis.AnnotationOverlayChrome.OverlayChromeShell(root, {
      toolbar: {
        onToggleExpanded: () => { toolbarExpanded = !toolbarExpanded; settingsOpen = false; render(); },
        onTogglePause: togglePause,
        onToggleModePanel: () => { modePanelOpen = !modePanelOpen; render(); },
        onSelectMode: () => { modePanelOpen = false; paused = false; toolbarCommands.setStructure(false); toolbarCommands.setLayout(false); toolbarCommands.setDrawing(false); syncPreview(); render(); },
        onToggleStructure: () => { modePanelOpen = true; toolbarCommands.setStructure(!interaction.is("structure")); },
        onToggleLayout: () => { modePanelOpen = true; toolbarCommands.setLayout(!interaction.is("layout")); },
        onToggleDrawing: () => { modePanelOpen = true; toolbarCommands.setDrawing(!interaction.is("drawing")); },
        onToggleWireframe: () => { layoutCanvas.mode(layoutCanvas.state.mode === "wireframe" ? "page" : "wireframe"); },
        onUndoInk: () => drawing.undo(),
        onBeginRegion: beginRegion,
        onCaptureVisible: () => captureScreenshot(),
        onFinish: () => finishSession(),
        onToggleMarkers: () => settings.showMarkers(!markersVisible),
        onCopy: copyFeedback,
        onOpenSend: sendFeedback,
        onOpenDraft: () => openDraftOverview(false),
        onClear: clearDraft,
        onOpenLibrary: async () => {
          try { await materials.openLibrary(lastSubmissionAddress); }
          catch (error) { setNotice(error.message); render(); }
        },
        onToggleSettings: () => { settingsOpen = !settingsOpen; render(); },
        onToggleTheme: () => { darkMode = !darkMode; render(); },
        onSettingsChange: (patch) => {
          if (patch.markerColor !== undefined) markerColor = patch.markerColor;
          applySettings(patch);
          if (patch.blockInteractions !== undefined) blockInteractions = patch.blockInteractions;
          const persisted = {};
          for (const key of ["autoSubmit", "includeImages", "includeReact", "confirmBeforeSend"]) {
            if (typeof patch[key] === "boolean") persisted[key] = patch[key];
          }
          if (Object.keys(persisted).length) void materials.updateSettings(persisted).catch(() => {});
          host.style.setProperty("--blue", markerColor);
          render();
        },
        onMove: (position) => { overlay.toolbarPosition = position; render(); },
      },
      structure: {
        onClose: () => toolbarCommands.setStructure(false),
        onFocus: (id) => structure.focus(id),
        onReturnToFullPath: () => structure.returnToFullPath(),
        onSetDepth: (depth) => structure.setDepth(depth),
        onAnnotate: () => structure.annotate(),
      },
      onShare: (options) => { void finishSession(options, true); },
      onSave: () => { void finishSession(undefined, true); },
    });

    const editor = node("div", "editor compact");
    editor.setAttribute("role", "group");
    editor.setAttribute("aria-label", "标注评论");
    const editorTop = node("div", "editor-top");
    const adjustment = iconButton("调整元素样式", "sliders", () => {
      if (!editor.classList.contains("compact")) {
        editor.classList.add("compact");
        renderResources();
        return;
      }
      const resource = selected.resources.find(({ id, kind }) => kind === "dom-element" &&
        (id === activeResource || id === selected.elementResourceId) && selected.elementHandles.get(id)?.isConnected)
        ?? selected.resources.find(({ id, kind }) => kind === "dom-element" && selected.elementHandles.get(id)?.isConnected);
      if (resource) openResourceEditor(resource);
    }, "icon");
    const input = node("textarea");
    input.setAttribute("aria-label", "添加评论");
    input.placeholder = "添加评论…";
    input.maxLength = 2000;
    input.rows = 1;
    input.addEventListener("input", () => { persistDraft(); render(); });
    input.addEventListener("keydown", (event) => {
      if (event.isComposing || event.key !== "Enter" || (!event.metaKey && !event.ctrlKey)) return;
      event.preventDefault();
      commentEditor.save();
    });
    const quickSave = iconButton("保存评论", "check", () => commentEditor.save(), "icon confirm");
    input.addEventListener("paste", onCommentPaste);
    const files = node("input");
    files.type = "file";
    files.multiple = true;
    files.hidden = true;
    files.addEventListener("change", () => {
      const chosen = [...files.files];
      files.value = "";
      void addResourceFiles(chosen, selected?.resourceSelection);
    });
    const resourceList = node("div", "resource-cards");
    const editorTools = node("div", "composer-tools");
    const addFile = iconButton("添加文件或图片", "attachment", () => {
      selected.resourceSelection = resourceSelection();
      files.click();
    }, "composer-tool");
    const cancelCompact = iconButton("取消评论", "close", () => commentEditor.cancel(), "composer-tool");
    const picker = new AnnotationMaterialPicker(materials, (entry) => {
      if (!selected) return;
      picker.close();
      appendResources(selected, [{
        kind: entry.kind, name: entryLabel(entry), target: entry.address,
      }], selected.resourceSelection);
    });
    const addMaterial = iconButton("添加素材", "plus", () => {
      selected.resourceSelection = resourceSelection();
      picker.toggle();
      render();
    }, "composer-tool");
    editorTools.append(addMaterial, addFile, cancelCompact, files);
    editorTop.append(adjustment, input, quickSave);
    const elementBar = node("div", "element-bar");
    const elementLabel = node("span");
    const styleScope = node("select", "style-scope");
    styleScope.setAttribute("aria-label", "样式作用域");
    styleScope.addEventListener("change", () => {
      activeClass = styleScope.value;
      buildProperties();
      render();
    });
    elementBar.append(elementLabel, styleScope);
    const editorGrip = dragHandle(editor, "移动评论面板", (position) => {
      overlay.editorPosition = position;
      render();
    });
    editorGrip.classList.add("editor-grip");
    const properties = node("div", "properties");
    const resourceNote = node("section", "resource-note");
    resourceNote.hidden = true;
    const noteHeader = node("div", "resource-note-header");
    const resourceNoteTitle = node("span");
    noteHeader.append(resourceNoteTitle, iconButton("关闭资料批注", "close", () => {
      resourceNote.hidden = true;
      renderResources();
    }, "composer-tool"));
    const resourceNoteInput = node("textarea");
    resourceNoteInput.placeholder = "为这份资料添加批注…";
    resourceNoteInput.setAttribute("aria-label", "资料批注");
    resourceNoteInput.rows = 1;
    resourceNoteInput.maxLength = 2000;
    resourceNoteInput.addEventListener("input", () => {
      const body = resourceNoteInput.value;
      selected.resources = selected.resources.map((entry) => entry.id === activeResource ?
        { ...entry, note: { id: entry.note?.id ?? resourceId(), body } } : entry);
      persistDraft();
    });
    resourceNote.append(noteHeader, resourceNoteInput);
    const footer = node("div", "editor-footer");
    const deleteNote = button("删除", () => feedback.active.remove(), "quiet");
    const cancel = button("取消", () => commentEditor.cancel(), "quiet");
    const save = iconButton("保存标注", "check", () => commentEditor.save(), "icon confirm");
    footer.append(cancel, deleteNote, save);
    editor.append(editorGrip, editorTop, resourceList, resourceNote, editorTools, picker.element, elementBar, properties, footer, resizeHandle(editor));

    const gallery = node("section", "screenshot-gallery resource-cards");
    gallery.setAttribute("aria-label", "页面截图");

    root.append(picking, ink, outline, hint, markerLayer, draftResources, editor, gallery, statusNotice, regionPicker);
    const layoutPanel = new LayoutPanel(layoutCanvas, root, {
      pick: () => { pickingLayoutTarget = true; setNotice("点选要加入布局的元素"); render(); },
      report: (message) => { setNotice(message); render(); },
    });
    document.documentElement.append(host);
    return { root, host, picking, outline, hint, markerLayer, markers: new Map(), chromeShell, statusNotice,
      regionPicker, gallery, editor, input, save, quickSave,
      deleteNote, adjustment, elementBar, elementLabel, properties, footer,
       resourceList, draftResources, cancelCompact, styleScope, resourceNote, resourceNoteTitle, resourceNoteInput,
      libraryPicker: picker, ink, layoutPanel };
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

  function markerLayout() {
    return notes.positions(viewport());
  }

  function markerButton(id, resourceId) {
    const positionForMarker = () => resourceId
      ? notes.resourcePositions(id, viewport()).get(resourceId) : markerLayout().get(id);
    const move = (point) => {
      if (resourceId) notes.moveResourceMarker(id, resourceId, point);
      else notes.moveMarker(id, point);
      invalidate();
    };
    const marker = button(String(notes.get(id).label), () => {
      if (capturing || imageEditor || paused || finishing) return;
      if (selected && selected.id !== id) dismissEditor();
      feedback.get(id).open();
      if (resourceId) {
        const entry = selected.resources.find((resource) => resource.id === resourceId);
        if (entry) openResourceEditor(entry);
      }
    }, "marker");
    let start = null;
    let moved = false;
    marker.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || capturing || imageEditor) return;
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
      move({ x: start.point.x + dx, y: start.point.y + dy });
    });
    marker.addEventListener("lostpointercapture", () => { start = null; });
    marker.addEventListener("click", (event) => {
      if (!moved || event.detail === 0) return;
      moved = false;
      event.stopImmediatePropagation();
    }, true);
    marker.addEventListener("keydown", (event) => {
      const delta = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
      if (!delta || capturing || imageEditor) return;
      const { x, y } = positionForMarker();
      event.preventDefault();
      move({ x: x + delta[0], y: y + delta[1] });
    });
    return marker;
  }

  function markerEntries(note, mainPosition) {
    const entries = [...notes.resourcePositions(note.id, viewport())].map(([resourceId, point]) => ({ resourceId, point }));
    if (note.elementResourceId || !entries.length) {
      entries.unshift({ resourceId: note.elementResourceId ?? null, point: mainPosition, primary: true });
    }
    return entries;
  }

  function syncMarkers() {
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
    draftResources.hidden = !selected || paused || interaction.is("region") || (!markersVisible && !capturing) || Boolean(imageEditor);
    if (draftResources.hidden) return;
    draftResources.replaceChildren(...unsavedMarkerEntries(selected).map(({ point, resourceId }) => {
      const address = draft?.addresses?.[`${selected.id}:${resourceId}`];
      const marker = node("div", "marker draft-marker", address ? addressKey(address) : String(selected.label));
      place(marker, point.x, point.y);
      return marker;
    }));
  }

  function unsavedMarkerEntries(note) {
    const { width, height } = viewport();
    const saved = notes.resourcePositions(note.id, { width, height });
    return [...note.resourceMarkerOrigins].filter(([id]) => !saved.has(id)).map(([resourceId, { x, y }]) => ({
      resourceId, point: { x: Math.max(14, Math.min(width - 14, x)), y: Math.max(14, Math.min(height - 14, y)) },
    }));
  }

  function renderScreenshots() {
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
        renderScreenshots();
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

  function render() {
    if (!overlay) return;
    const selectingRegion = interaction.is("region");
    const drawingMode = interaction.is("drawing");
    const inspectingStructure = interaction.is("structure");
    const editingLayout = interaction.is("layout");
    const { outline, hint, chromeShell, editor, gallery, statusNotice, picking } = overlay;
    syncMarkers();
    editor.inert = gallery.inert = finishing || loadingDraft;
    const chromeHidden = capturing || Boolean(imageEditor) || selectingRegion;
    picking.hidden = chromeHidden || paused || drawingMode || (editingLayout && !pickingLayoutTarget) || finishing || loadingDraft || !draft;
    overlay.layoutPanel.render(editingLayout && !chromeHidden && !paused && !pickingLayoutTarget && !finishing && !loadingDraft);
    overlay.ink.hidden = paused || Boolean(imageEditor);
    overlay.ink.classList.toggle("drawing", drawingMode && !chromeHidden && !finishing && !loadingDraft && Boolean(draft));
    PageDrawing.paint(drawing);
    overlay.regionPicker.hidden = !selectingRegion;
    const hasContent = notes.hasContents || draft?.hasContents || drawing.state.strokes.length || layoutCanvas.state.items.length;
    chromeShell.render({
      toolbar: {
         visible: !chromeHidden, expanded: toolbarExpanded, inert: finishing || loadingDraft,
         paused, mode: interaction.current, wireframe: layoutCanvas.state.mode === "wireframe",
         modePanelOpen,
        markersVisible, hasContent: Boolean(hasContent),
        canClear: Boolean(notes.hasContents || drawing.state.strokes.length || layoutCanvas.state.items.length),
        canOpenLibrary: Boolean(lastSubmissionAddress && (paused || (!notes.hasContents && !selected))),
        canUseModes: Boolean(draft && !selected?.readingFiles), annotationCount: [...notes.values()].length,
        position: overlay.toolbarPosition ?? null, copied: notice === "已复制反馈 Markdown",
        rootId: draft?.rootId, pageCount: draft?.pages?.length ?? 0,
        darkMode, settingsOpen, settings: { markerColor, autoSubmit, includeImages, includeReact, confirmBeforeSend, blockInteractions },
      },
      draft: draft ? { rootId: draft.rootId, pages: draft.pages ?? [], addresses: draft.addresses ?? {}, currentUrl: location.href } : null,
       structure: { ...structure.state, visible: !chromeHidden && !paused && inspectingStructure,
        highlightRect: ComponentStructure.highlight(structure), darkMode, canAnnotate: !selected,
        toolbarPosition: overlay.toolbarPosition ?? null },
    });
    const toolbar = chromeShell.toolbarBounds() ?? { left: innerWidth - 300, top: innerHeight - 64 };

    gallery.hidden = chromeHidden || paused || inspectingStructure || editingLayout || !notes.latestScreenshot;
    if (!gallery.hidden) placePanel(gallery, toolbar.left, toolbar.top - gallery.offsetHeight - 8);
    statusNotice.hidden = !notice || chromeHidden;
    if (!statusNotice.hidden) {
      statusNotice.textContent = notice;
      const bottom = gallery.hidden ? toolbar.top : gallery.offsetTop;
      placePanel(statusNotice, toolbar.left, bottom - statusNotice.offsetHeight - 8);
    }

    const editingElement = selected?.elementHandles.get(activeResource);
    const subject = editingElement?.isConnected ? { rect: bounds(editingElement) }
      : selected ? geometry(selected) : null;
    const hoverTarget = hovered?.isConnected ? hovered : null;
    const rect = hoverTarget ? bounds(hoverTarget) : (inspectingStructure && ComponentStructure.highlight(structure)) || subject?.rect;
    outline.hidden = capturing || paused || selectingRegion || !rect;
    if (!outline.hidden) {
      place(outline, rect.x, rect.y);
      outline.style.width = rect.width + "px";
      outline.style.height = rect.height + "px";
    }
    hint.hidden = capturing || paused || selectingRegion || !hoverTarget || !rect;
    if (!hint.hidden) {
      const css = getComputedStyle(hoverTarget);
      hint.textContent = hoverTarget.localName + "  " + Math.round(rect.width) + " × " +
        Math.round(rect.height) + "\n颜色  " + css.color + "\n字体  " + css.fontSize + " " + css.fontFamily;
      placePanel(hint, rect.x, rect.y - hint.offsetHeight - 8);
    }

    editor.hidden = capturing || paused || drawingMode || editingLayout || selectingRegion || !selected || Boolean(imageEditor);
    if (!editor.hidden) {
      const compact = editor.classList.contains("compact");
      overlay.adjustment.setAttribute("aria-expanded", String(!compact));
      overlay.properties.hidden = overlay.elementBar.hidden = overlay.footer.hidden = compact;
      overlay.quickSave.hidden = !compact;
      overlay.cancelCompact.hidden = !compact;
      overlay.save.disabled = overlay.quickSave.disabled = !canSaveComment();
      const point = (selected.id && markerLayout().get(selected.id)) || selected.capturePoint;
      const openToRight = point.x + editor.offsetWidth + 34 < innerWidth;
      const adjacent = {
        x: openToRight ? point.x + 30 : point.x - editor.offsetWidth - 18,
        y: point.y + 14,
      };
      const position = overlay.editorPosition ?? adjacent;
      placePanel(editor, position.x, position.y);
    }
  }

  function viewport() {
    return { width: innerWidth, height: innerHeight, devicePixelRatio, scrollX, scrollY };
  }

  function pageMetadata({ includeFiles = false, includeDraft = true } = {}) {
    const positions = markerLayout();
    return {
      url: location.href,
      viewport: viewport(),
      annotations: [...notes.values()].map((note) => {
        const editing = includeDraft && selected?.id === note.id;
        const view = editing ? { ...selected, comment: overlay.input.value } : note;
        const markers = [...markerEntries(view, positions.get(note.id)), ...(editing ? unsavedMarkerEntries(view) : [])]
          .filter(({ resourceId, point }) => point && (!resourceId || view.resources.some(({ id }) => id === resourceId)))
          .map(({ resourceId, point, primary }) => ({ resourceId, point, primary }));
        return { ...serialize(view, includeFiles), markers };
      }),
    };
  }

  function captureResult() {
    const entry = notes.latestScreenshot;
    if (!entry) return null;
    const { capture, dataUrl, previewDataUrl, mimeType, id } = entry;
    return { ...capture, imageId: id, screenshot: { mimeType, dataUrl: previewDataUrl || dataUrl },
      imageReview: publicResource(entry).imageReview };
  }

  function emitCaptureResult() {
    emitChange("images");
  }

  function emitChange(topic) {
    queueMicrotask(() => window.dispatchEvent(new CustomEvent("annotation:change", { detail: topic })));
  }

  async function captureScreenshot(region) {
    reconcileUrl();
    if (!canCapture()) return;
    await draftWrite;
    if (!canCapture() || draft.writeFailed) return;
    const session = notes;
    const metadata = pageMetadata();
    capturing = true;
    hovered = null;
    render();
    let succeeded = false;
    try {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const reply = await chrome.runtime.sendMessage({ type: "annotation.capture" });
      if (!reply?.dataUrl) throw new Error(reply?.error ?? "截图失败，请重试");
      const dataUrl = await captureRegion.crop(reply.dataUrl, region, metadata.viewport);
      if (notes !== session) return;
      if (JSON.stringify(pageMetadata()) !== JSON.stringify(metadata)) {
        throw new Error("截图期间页面位置或标注已变化，请重试");
      }
      session.addScreenshot({ id: resourceId(), kind: "image", name: region ? "选区截图" : "可见区域截图",
        mimeType: "image/png", dataUrl, captured: true,
        capture: { ...metadata, ...(region && { captureRegion: region }) },
      });
      persistDraft();
      renderScreenshots();
      setNotice("截图已加入页面反馈");
      succeeded = true;
    } catch (error) {
      if (notes === session) setNotice(error.message);
    } finally {
      capturing = false;
      render();
      if (succeeded && selected) overlay.input.focus();
      else if (succeeded) overlay.chromeShell.focusControl("pause");
      if (succeeded) emitCaptureResult();
    }
  }

  async function copyScreenshot(png) {
    try {
      await new ImageClipboardDestination().publish(png);
      setNotice("截图已复制到剪贴板");
    } catch (error) {
      setNotice(error.message || "复制失败，可从图片卡片下载");
    }
    render();
  }

  function pageContents() {
    return notes.submission({ ...pageMetadata({ includeFiles: true, includeDraft: false }), title: document.title,
      appinfo: draft?.page?.appinfo ?? null, strokes: drawing.state.strokes, layout: LayoutCanvas.snapshot(layoutCanvas) });
  }

  function draftContents() {
    const page = pageContents();
    if (selected) {
      page.composer = { pending: selected.pending, meaningful: Boolean(canSaveComment()),
        note: pageMetadata({ includeFiles: true }).annotations.find(({ id }) => id === selected.id) };
      if (selected.pending) page.annotations = page.annotations.filter(({ id }) => id !== selected.id);
    }
    return page;
  }

})();
