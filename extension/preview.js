(() => {
  const layoutFields = [["width", "宽度"], ["height", "高度"], ["margin", "外边距"], ["padding", "内边距"],
    ["gap", "间距"], ["display", "布局方式"], ["flex-direction", "排列方向"], ["justify-content", "主轴对齐"],
    ["align-items", "交叉轴对齐"], ["grid-template-columns", "网格列"], ["translate", "位移"], ["order", "顺序"]];
  const fields = [
    ["text", "文本"], ["color", "文本颜色"], ["background-color", "背景"],
    ["opacity", "不透明度"], ["font-family", "字体"], ["font-size", "字号"],
    ["font-weight", "字重"], ["line-height", "行高"], ["letter-spacing", "字距"],
    ["border-radius", "圆角"], ...layoutFields,
  ];
  const touched = [];
  const textNode = (element) => {
    const meaningful = [...element.childNodes].filter((child) => child.textContent.trim() || child.nodeType === Node.ELEMENT_NODE);
    return meaningful.length === 1 && meaningful[0].nodeType === Node.TEXT_NODE ? meaningful[0] : null;
  };

  function supported(element, key) {
    if (!element?.style) return false;
    return key !== "text" || Boolean(textNode(element));
  }

  function read(element, key) {
    if (key === "text") return textNode(element)?.data ?? "";
    return getComputedStyle(element).getPropertyValue(key).trim();
  }

  function apply(element, key, value) {
    if (!supported(element, key)) return;
    if (key === "text") {
      const text = textNode(element);
      const before = text.data;
      text.data = value;
      touched.push(() => { if (text.data === value) text.data = before; });
    } else {
      const before = element.style.getPropertyValue(key);
      const priority = element.style.getPropertyPriority(key);
      element.style.setProperty(key, value, "important");
      const written = element.style.getPropertyValue(key);
      touched.push(() => {
        if (element.style.getPropertyValue(key) !== written || element.style.getPropertyPriority(key) !== "important") return;
        if (before) element.style.setProperty(key, before, priority);
        else element.style.removeProperty(key);
      });
    }
  }

  function restore() {
    while (touched.length) touched.pop()();
  }

  function applyClass(element, className, property, value) {
    const root = element.getRootNode();
    if (!element.classList.contains(className) || !root.adoptedStyleSheets || !valid(property, value)) return;
    const sheet = new CSSStyleSheet();
    const index = sheet.insertRule("." + CSS.escape(className) + " {}");
    sheet.cssRules[index].style.setProperty(property, value, "important");
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    touched.push(() => {
      root.adoptedStyleSheets = root.adoptedStyleSheets.filter((current) => current !== sheet);
    });
  }

  function applyToAnnotation(annotation) {
    for (const change of annotation.changes ?? []) {
      const element = annotation.elementHandles?.get(change.elementResourceId);
      if (!element?.isConnected) continue;
      if (change.className) applyClass(element, change.className, change.property, change.to);
      else apply(element, change.property, change.to);
    }
  }

  function sync(notes, draft) {
    restore();
    for (const note of notes) {
      if (note.id !== draft?.original?.id) applyToAnnotation(note);
    }
    if (draft) applyToAnnotation(draft);
  }

  function valid(key, value) {
    if (key === "text") return Boolean(value.trim());
    return value.trim() && CSS.supports(key, value.trim());
  }

  globalThis.annotationPreview = { fields, layoutFields, supported, read, sync, restore, valid };
})();
