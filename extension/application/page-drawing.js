(() => {
  if (globalThis.AnnotationPageDrawing) return;
  const { DocumentObject } = globalThis.AnnotationDocumentObjects;

  class PageDrawing extends DocumentObject {
    #strokes = [];
    #surface;
    #change;

    constructor(change) { super(); this.#change = change; }
    get state() { return { strokes: structuredClone(this.#strokes) }; }
    undo() {
      if (!this.#strokes.pop()) return false;
      this.#change();
      return true;
    }
    clear() { this.#strokes = []; this.#change(); }

    static mount(drawing, surface) {
      drawing.#surface = surface;
      let pointer;
      let stroke;
      const sample = (event) => ({ x: event.clientX + scrollX, y: event.clientY + scrollY });
      surface.addEventListener("pointerdown", (event) => {
        if (!event.isTrusted || event.button !== 0 || stroke || drawing.#strokes.length >= 256) return;
        pointer = event.pointerId;
        surface.setPointerCapture(pointer);
        stroke = [sample(event)];
        drawing.#strokes.push(stroke);
        PageDrawing.paint(drawing);
      });
      surface.addEventListener("pointermove", (event) => {
        if (!event.isTrusted || pointer !== event.pointerId || !stroke || stroke.length >= 2048) return;
        stroke.push(sample(event));
        PageDrawing.paint(drawing);
      });
      surface.addEventListener("lostpointercapture", (event) => {
        if (pointer !== event.pointerId || !stroke) return;
        if (stroke.length === 1) stroke.push({ x: stroke[0].x + 0.1, y: stroke[0].y });
        stroke = undefined;
        drawing.#change();
      });
    }

    static restore(drawing, strokes) { drawing.#strokes = structuredClone(strokes ?? []); }

    static paint(drawing) {
      const surface = drawing.#surface;
      if (!surface) return;
      const width = Math.round(innerWidth * devicePixelRatio);
      const height = Math.round(innerHeight * devicePixelRatio);
      if (surface.width !== width) surface.width = width;
      if (surface.height !== height) surface.height = height;
      const context = surface.getContext("2d");
      context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, -scrollX * devicePixelRatio, -scrollY * devicePixelRatio);
      context.clearRect(scrollX, scrollY, innerWidth, innerHeight);
      context.strokeStyle = "#e23e43";
      context.lineWidth = 3;
      context.lineJoin = context.lineCap = "round";
      for (const [start, ...points] of drawing.#strokes) {
        context.beginPath();
        context.moveTo(start.x, start.y);
        for (const point of points) context.lineTo(point.x, point.y);
        context.stroke();
      }
    }
  }

  globalThis.AnnotationPageDrawing = PageDrawing;
})();
