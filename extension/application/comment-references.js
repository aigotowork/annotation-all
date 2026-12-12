(() => {
  if (globalThis.CommentReferences) return;

  const addressMention = /\[(?:\.[1-9]\d*|[1-9]\d{2,}(?:\.[1-9]\d*)*)\](?!\()/g;

  function hasComment(body) {
    return Boolean(body.replace(addressMention, "").trim());
  }

  function urlFor(text) {
    try {
      const value = new URL(text);
      return ["https:", "http:"].includes(value.protocol) ? value.href : null;
    } catch {
      return null;
    }
  }

  globalThis.CommentReferences = { hasComment, urlFor };
})();
