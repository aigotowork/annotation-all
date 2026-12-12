(() => {
  if (Object.hasOwn(window, "annotation")) return;
  globalThis.AnnotationReactInspection.listen();
  const { DocumentObjectClient } = globalThis.AnnotationDocumentObjects;
  Object.defineProperty(window, "annotation", { value: new DocumentObjectClient().connect() });
})();
