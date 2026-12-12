/** @aiPurpose Coordinate CSS-owned motion with React mounting and cancellable exit completion. */
import { useLayoutEffect, useRef, useState, type RefObject } from "react";

function afterMotion(element: HTMLElement, complete: () => void) {
  const cancellation = new AbortController();
  const pending = element.getAnimations().map(animation => animation.finished);
  void Promise.allSettled(pending).then(() => {
    if (!cancellation.signal.aborted) complete();
  });
  return () => cancellation.abort();
}

/** @aiPurpose Retain a closing panel until its transitions finish. @aiUsage Attach ref to the panel styled by data-panel-open. */
export function usePanelPresence(open: boolean, options: { keepMounted?: boolean; onExited?: () => void } = {}) {
  const ref = useRef<HTMLDivElement>(null);
  const [retained, retain] = useState(open);
  const notify = useRef(options.onExited);
  const mounted = open || retained || Boolean(options.keepMounted);

  useLayoutEffect(() => { notify.current = options.onExited; });
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    // Reading the initial style establishes the transition's origin on mount.
    void panel.getBoundingClientRect();
    panel.dataset.panelOpen = String(open);
    panel.dataset.panelPresent = "true";
    if (open) {
      retain(true);
      return;
    }
    return afterMotion(panel, () => {
      delete panel.dataset.panelPresent;
      retain(false);
      notify.current?.();
    });
  }, [open, mounted]);
  return { ref, mounted };
}

/** @aiPurpose Notify the owner after a committed exit finishes. @aiUsage Keep the exiting element mounted until this callback fires. */
export function useExitCompletion<T extends HTMLElement>(ref: RefObject<T | null>, exiting: boolean, complete: () => void) {
  const latest = useRef(complete);
  useLayoutEffect(() => { latest.current = complete; });
  useLayoutEffect(() => {
    if (exiting && ref.current) return afterMotion(ref.current, () => latest.current());
  }, [exiting, ref]);
}
