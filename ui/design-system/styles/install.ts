/** @aiPurpose Install each component's stylesheet once in its rendering document or ShadowRoot. */
import { useCallback } from "react";

/** @aiPurpose Deduplicate component styles within a rendering root. @aiUsage Pass getRootNode(), a stable stylesheet id and compiled CSS. */
export function ensureStyles(root: Node | null | undefined, id: string, css: string | undefined): void {
  if (!root || !css) return;
  const document = root.ownerDocument ?? (root.nodeType === 9 ? root as Document : null);
  const container = root.nodeType === 9 ? document?.head : root.nodeType === 11 ? root as ShadowRoot : null;
  if (!container || !document) return;
  const installed = Array.from(container.querySelectorAll<HTMLStyleElement>("style[data-annotation-all-styles]"));
  if (installed.some(style => {
    const names = style.getAttribute("data-annotation-all-styles")!.split(/\s+/);
    return names.includes(id) || names.includes("toolbar");
  })) return;
  const sheet = document.createElement("style");
  sheet.textContent = css;
  sheet.setAttribute("data-annotation-all-styles", id);
  container.append(sheet);
}

/** @aiPurpose Install styles at a component's actual rendering boundary. @aiUsage Use the returned callback as an element ref. */
export function useEnsureStyles(id: string, css: string | undefined) {
  return useCallback((node: Element | null) => {
    ensureStyles(node?.getRootNode(), id, css);
  }, [css, id]);
}
