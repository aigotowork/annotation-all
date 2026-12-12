/** @aiPurpose Declare the document-local native image editor entry point. */
export {};
declare global {
  var annotationImageEditor: {
    open(root: ShadowRoot, state: {
      screenshot: { dataUrl: string };
      imageReview?: { marks: { tool: string; color: string; points: { x: number; y: number }[] }[]; description: { body: string } };
    }, actions: { onSave(): void; onClose(): void }): { cancel(): void };
  };
  var annotationOverlayStyles: string;
}
