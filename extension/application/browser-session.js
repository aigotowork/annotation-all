(() => {
  if (globalThis.AnnotationAllSession) return;

  // Keeps live DOM handles and display labels at the browser boundary.
  class AnnotationAllSession {
    #draft = new globalThis.AnnotationDomain.AnnotationDraft();
    #views = new Map();
    #screenshots = new Map();
    #latestScreenshotId;

    get size() { return this.#views.size; }
    get hasContents() { return this.size > 0 || this.#screenshots.size > 0; }
    get latestScreenshot() { return this.#screenshots.get(this.#latestScreenshotId) ?? null; }
    get screenshots() { return [...this.#screenshots.values()]; }
    screenshot(id) { return this.#screenshots.get(id); }
    addScreenshot(screenshot) {
      this.#screenshots.set(screenshot.id, screenshot);
      this.#latestScreenshotId = screenshot.id;
    }
    removeScreenshot(id) {
      this.#screenshots.delete(id);
      if (id === this.#latestScreenshotId) this.#latestScreenshotId = this.screenshots.at(-1)?.id;
    }
    reviewScreenshot(id, { dataUrl, review }) {
      const screenshot = this.#screenshots.get(id);
      this.addScreenshot({ ...screenshot, previewDataUrl: dataUrl, imageReview: review });
    }

    submission(page) { return { ...page, screenshots: this.screenshots }; }

    clearDraft() {
      this.#draft.clear();
      this.#views.clear();
      this.#screenshots.clear();
      this.#latestScreenshotId = undefined;
    }

    has(id) { return this.#views.has(id); }
    get(id) { return this.#views.get(id); }
    values() { return this.#views.values(); }

    save(anchor, body, restored) {
      const content = {
        body,
        resources: anchor.resources,
        styleChanges: anchor.changes ?? [],
      };
      const point = anchor.capturePoint;
      const annotation = anchor.id
        ? this.#draft.edit(anchor.id, content)
        : this.#draft.create(anchor.resourceId, content, restored?.point ?? { x: point.x + 12, y: point.y - 12 }, restored?.label);
      this.#draft.syncResourceMarkers(annotation.id, anchor.resourceMarkerOrigins ?? new Map());
      const snapshot = annotation.snapshot();
      const view = {
        ...anchor, id: snapshot.id, label: snapshot.label, comment: snapshot.body, resources: snapshot.resources,
        changes: snapshot.styleChanges,
      };
      this.#views.set(view.id, view);
      return view;
    }

    remove(id) {
      if (!this.#draft.remove(id)) return false;
      this.#views.delete(id);
      return true;
    }

    positions(viewport) { return this.#draft.positions(viewport); }
    moveMarker(id, point) { this.#draft.moveMarker(id, point); }
    resourcePositions(id, viewport) { return this.#draft.resourcePositions(id, viewport); }
    moveResourceMarker(id, resourceId, point) { this.#draft.moveResourceMarker(id, resourceId, point); }
  }

  globalThis.AnnotationAllSession = AnnotationAllSession;
})();
