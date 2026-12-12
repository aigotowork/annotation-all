/** @aiPurpose Own supersedable action identities and their delayed feedback. */
import { useEffect, useState } from "react";
import { originalSetTimeout } from "../motion/page-motion";

class LatestAction {
  private revision = 0;
  private pending = new Set<ReturnType<typeof setTimeout>>();

  start = () => {
    for (const timer of this.pending) clearTimeout(timer);
    this.pending.clear();
    this.revision += 1;
    return this.revision;
  };

  isCurrent = (revision: number) => revision === this.revision;

  schedule = (revision: number, callback: () => void, delay: number) => {
    if (!this.isCurrent(revision)) return;
    const timer = originalSetTimeout(() => {
      this.pending.delete(timer);
      if (this.isCurrent(revision)) callback();
    }, delay);
    this.pending.add(timer);
  };
}

/** @aiPurpose Keep only feedback belonging to the latest action. @aiUsage Call start before work and guard asynchronous results with isCurrent. */
export function useLatestAction() {
  const [operation] = useState(() => new LatestAction());
  useEffect(() => () => { operation.start(); }, [operation]);
  return operation;
}
