(() => {
  if (globalThis.annotationAllController) return;

  let notes = new globalThis.AnnotationAllSession();
  const { BrowserDownloadDestination, ImageClipboardDestination } =
    globalThis.AnnotationDeliveryAdapters;
  const {
    pointInViewport, bounds, center, selectorFor, ElementLocator, elementDetails, elementAt,
    elementResource: buildElementResource, anchorFor: buildAnchorFor, geometry, publicResource, serialize,
  } = globalThis.AnnotationDomCapture;
  const { node, place, placePanel, createRegionPicker } = globalThis.AnnotationOverlayDom;
  const {
    renderPropertyPanel, createResizeHandle, createMarkerButton, renderScreenshotGallery,
    renderResourceCards, syncMarkerLayer, createCommentEditorPanel,
  } = globalThis.AnnotationOverlayViews;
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
    async delivery(address = lastSubmissionAddress) {
      if (!address) return null;
      const observation = await materials.library.resource(address).open();
      if (observation.state === "missing" || !observation.delivery) return null;
      return observation.delivery();
    }
    async decide(decision, address = lastSubmissionAddress) {
      if (!address) throw new Error("当前页面尚无已提交的反馈任务");
      const observation = await materials.library.resource(address).open();
      if (observation.state === "missing" || !observation.agentTaskDecision) throw new Error("找不到对应的已提交反馈");
      return observation.agentTaskDecision(decision);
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
        const { status, element } = ElementLocator.find(selector, { ignoreHost: overlay?.host });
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

  function anchorFor(element, point) {
    return buildAnchorFor(element, point, { resourceId, reactInspection });
  }

  function elementResource(element, id, rect = bounds(element)) {
    return buildElementResource(element, id, { reactInspection, rect });
  }

  function resolveTarget(target) {
    ensureEditable();
    if (typeof target === "string" && target.trim()) {
      const { element } = ElementLocator.find(target, { ignoreHost: overlay?.host });
      if (!element) throw new Error("选择器必须匹配唯一的页面元素");
      const point = center(bounds(element));
      if (!pointInViewport(point.x, point.y)) throw new Error("目标中心不在当前视口");
      return anchorFor(element, point);
    }
    if (target && pointInViewport(target.x, target.y)) {
      const element = elementAt(target.x, target.y, { ignoreHost: overlay?.host });
      if (element === overlay.host) throw new Error("请指定网页内的目标");
      return anchorFor(element, target);
    }
    throw new Error("请传入唯一选择器或视口坐标");
  }

  function onPointerMove(event) {
    reconcileUrl();
    if (capturing || imageEditor || loadingDraft) return;
    const target = elementAt(event.clientX, event.clientY, { ignoreHost: overlay?.host });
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
    const element = elementAt(event.clientX, event.clientY, { ignoreHost: overlay?.host });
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

  function buildProperties() {
    renderPropertyPanel({
      overlay, selected, activeResource, activeClass,
      setActiveClass: (next) => { activeClass = next; },
      preview, materialMention, recordProperty,
    });
  }

  function resizeHandle(panel) {
    return createResizeHandle(panel, (position) => { overlay.editorPosition = position; }, render);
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
    renderResourceCards({
      overlay, editor: selected, activeResource, materialMention, openResourceEditor,
      removeResource, previewElementDetails, materials, entryLabel,
    });
    if (selected) render();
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
    const regionPicker = createRegionPicker(captureRegion, (box) => {
      interaction.set("selection");
      void captureScreenshot(box);
    });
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

    const picker = new AnnotationMaterialPicker(materials, (entry) => {
      if (!selected) return;
      picker.close();
      appendResources(selected, [{
        kind: entry.kind, name: entryLabel(entry), target: entry.address,
      }], selected.resourceSelection);
    });
    const editorView = createCommentEditorPanel({
      pickerElement: picker.element,
      resizeHandle,
      onToggleAdjustment: (panel) => {
        if (!panel.classList.contains("compact")) {
          panel.classList.add("compact");
          renderResources();
          return;
        }
        const resource = selected.resources.find(({ id, kind }) => kind === "dom-element" &&
          (id === activeResource || id === selected.elementResourceId) && selected.elementHandles.get(id)?.isConnected)
          ?? selected.resources.find(({ id, kind }) => kind === "dom-element" && selected.elementHandles.get(id)?.isConnected);
        if (resource) openResourceEditor(resource);
      },
      onCommentInput: () => { persistDraft(); render(); },
      onSave: () => commentEditor.save(),
      onCancel: () => commentEditor.cancel(),
      onDelete: () => feedback.active.remove(),
      onPaste: onCommentPaste,
      onBeforePickFiles: () => { selected.resourceSelection = resourceSelection(); },
      onFilesChosen: (chosen) => { void addResourceFiles(chosen, selected?.resourceSelection); },
      onToggleMaterialPicker: () => {
        selected.resourceSelection = resourceSelection();
        picker.toggle();
        render();
      },
      onStyleScopeChange: (value) => {
        activeClass = value;
        buildProperties();
        render();
      },
      onMoveEditor: (position) => { overlay.editorPosition = position; render(); },
      onCloseResourceNote: () => renderResources(),
      onResourceNoteInput: (body) => {
        selected.resources = selected.resources.map((entry) => entry.id === activeResource ?
          { ...entry, note: { id: entry.note?.id ?? resourceId(), body } } : entry);
        persistDraft();
      },
    });
    const { editor } = editorView;

    const gallery = node("section", "screenshot-gallery resource-cards");
    gallery.setAttribute("aria-label", "页面截图");

    root.append(picking, ink, outline, hint, markerLayer, draftResources, editor, gallery, statusNotice, regionPicker);
    const layoutPanel = new LayoutPanel(layoutCanvas, root, {
      pick: () => { pickingLayoutTarget = true; setNotice("点选要加入布局的元素"); render(); },
      report: (message) => { setNotice(message); render(); },
    });
    document.documentElement.append(host);
    return {
      root, host, picking, outline, hint, markerLayer, markers: new Map(), chromeShell, statusNotice,
      regionPicker, gallery, draftResources, ...editorView, libraryPicker: picker, ink, layoutPanel,
    };
  }

  function markerLayout() {
    return notes.positions(viewport());
  }

  function markerButton(id, resourceId) {
    return createMarkerButton({
      id, resourceId, notes, viewport,
      isBusy: (dragOnly) => dragOnly ? (capturing || imageEditor) : (capturing || imageEditor || paused || finishing),
      onSelect: (noteId, resId) => {
        if (selected && selected.id !== noteId) dismissEditor();
        feedback.get(noteId).open();
        if (resId) {
          const entry = selected.resources.find((resource) => resource.id === resId);
          if (entry) openResourceEditor(entry);
        }
      },
      onMove: (noteId, resId, point) => {
        if (resId) notes.moveResourceMarker(noteId, resId, point);
        else notes.moveMarker(noteId, point);
        invalidate();
      },
    });
  }

  function markerEntries(note, mainPosition) {
    const entries = [...notes.resourcePositions(note.id, viewport())].map(([resourceId, point]) => ({ resourceId, point }));
    if (note.elementResourceId || !entries.length) {
      entries.unshift({ resourceId: note.elementResourceId ?? null, point: mainPosition, primary: true });
    }
    return entries;
  }

  function syncMarkers() {
    syncMarkerLayer({
      overlay, notes, selected, draft, paused, markersVisible, capturing,
      selectingRegion: interaction.is("region"), imageEditor,
      addressKey, markerLayout, markerEntries, unsavedMarkerEntries, markerButton,
    });
  }

  function unsavedMarkerEntries(note) {
    const { width, height } = viewport();
    const saved = notes.resourcePositions(note.id, { width, height });
    return [...note.resourceMarkerOrigins].filter(([id]) => !saved.has(id)).map(([resourceId, { x, y }]) => ({
      resourceId, point: { x: Math.max(14, Math.min(width - 14, x)), y: Math.max(14, Math.min(height - 14, y)) },
    }));
  }

  function renderScreenshots() {
    renderScreenshotGallery({ overlay, notes, images, copyScreenshot, download, persistDraft, render });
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
