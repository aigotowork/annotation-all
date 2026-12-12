/** @aiPurpose Own annotation text normalization and contextual display projections. */
export class AnnotationText {
  constructor(readonly value: string) {}
  get submission() { return this.value.trim(); }
  get singleLine() { return this.value.replace(/\s+/g, " "); }
  excerpt(limit: number) {
    return this.value.length > limit ? `${this.value.slice(0, limit)}…` : this.value;
  }
  canSubmit(allowEmpty: boolean) { return allowEmpty || this.submission.length > 0; }
}

/** @aiPurpose Focus the document-local editor through host focus traps. @aiUsage Pass the actual textarea, including one rendered in a ShadowRoot. */
export function focusAnnotationField(field: HTMLTextAreaElement | null, compact: boolean) {
  if (!field) return;
  const document = field.ownerDocument;
  const suppress = (event: Event) => event.stopImmediatePropagation();
  const events = ["focusin", "focusout"];
  events.forEach(name => document.addEventListener(name, suppress, true));
  try {
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
    field.scrollTop = compact ? 0 : field.scrollHeight;
  } finally {
    events.forEach(name => document.removeEventListener(name, suppress, true));
  }
}
