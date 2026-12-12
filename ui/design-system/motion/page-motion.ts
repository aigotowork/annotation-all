/** @aiPurpose Suspend host-page motion while keeping annotation UI scheduling independent. */
type DeferredCall = { kind: "timer" | "frame"; run: () => void };

const uiSelector = "[data-feedback-toolbar], [data-annotation-popup], [data-annotation-marker]";
const controllers = Symbol.for("annotation-all.page-motion");
const host = globalThis as typeof globalThis & { [controllers]?: PageMotion };

class PageMotion {
  readonly timeout = globalThis.setTimeout.bind(globalThis);
  readonly interval = globalThis.setInterval.bind(globalThis);
  readonly frame: typeof requestAnimationFrame = typeof requestAnimationFrame === "function"
    ? requestAnimationFrame.bind(globalThis)
    : callback => Number(this.timeout(() => callback(performance.now()), 16));
  private readonly clearTimer = globalThis.clearTimeout.bind(globalThis);
  private readonly cancelFrame = typeof cancelAnimationFrame === "function" ? cancelAnimationFrame.bind(globalThis) : (id: number) => this.clearTimer(id);
  private readonly timerCalls = new Map<number, DeferredCall>();
  private readonly frameCalls = new Map<number, DeferredCall>();
  private installed = false;
  private paused = false;
  private backlog = new Set<DeferredCall>();
  private animations: Animation[] = [];
  private videos = new Set<HTMLVideoElement>();
  private stylesheet?: HTMLStyleElement;

  install() {
    if (this.installed || typeof window === "undefined") return;
    this.installed = true;
    const browser: Window = window;
    const timer: Window["setTimeout"] = (handler: TimerHandler, delay?: number, ...arguments_: unknown[]) => {
      if (typeof handler !== "function") return Number(this.timeout(handler, delay));
      const call: DeferredCall = { kind: "timer", run: () => {
        if (!this.timerCalls.delete(id)) return;
        handler(...arguments_);
      } };
      const id = Number(this.timeout(() => this.dispatch(call), delay));
      this.timerCalls.set(id, call);
      return id;
    };
    browser.setTimeout = timer;
    browser.clearTimeout = id => {
      const call = this.timerCalls.get(Number(id));
      if (call) { this.backlog.delete(call); this.timerCalls.delete(Number(id)); }
      this.clearTimer(id);
    };
    browser.setInterval = (handler: TimerHandler, delay?: number, ...arguments_: unknown[]) => {
      if (typeof handler !== "function") return Number(this.interval(handler, delay));
      return Number(this.interval(() => { if (!this.paused) handler(...arguments_); }, delay));
    };
    window.requestAnimationFrame = callback => {
      const call: DeferredCall = { kind: "frame", run: () => {
        if (!this.frameCalls.delete(id)) return;
        callback(performance.now());
      } };
      const id = this.frame(() => this.dispatch(call));
      this.frameCalls.set(id, call);
      return id;
    };
    window.cancelAnimationFrame = id => {
      const call = this.frameCalls.get(id);
      if (call) { this.backlog.delete(call); this.frameCalls.delete(id); }
      this.cancelFrame(id);
    };
  }

  private dispatch(call: DeferredCall) {
    if (this.paused) this.backlog.add(call);
    else call.run();
  }

  freeze() {
    if (typeof document === "undefined" || this.paused) return;
    this.install();
    this.paused = true;
    this.animations = document.getAnimations().filter(animation => {
      const target = (animation.effect as KeyframeEffect | null)?.target;
      return animation.playState === "running" && !(target instanceof Element && target.closest(uiSelector));
    });
    this.animations.forEach(animation => animation.pause());
    const exclusion = uiSelector.split(", ").flatMap(selector => [selector, `${selector} *`]).join(", ");
    this.stylesheet = document.createElement("style");
    this.stylesheet.textContent = `*:not(:is(${exclusion})) { animation-play-state: paused !important; transition-property: none !important; }`;
    document.head.append(this.stylesheet);
    document.querySelectorAll("video").forEach(video => {
      if (!video.paused && !video.closest(uiSelector)) {
        this.videos.add(video);
        video.pause();
      }
    });
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    for (const animation of this.animations) {
      try { animation.play(); } catch { /* A removed animation no longer needs resuming. */ }
    }
    this.animations = [];
    this.stylesheet?.remove();
    this.stylesheet = undefined;
    for (const video of this.videos) void video.play().catch(() => {});
    this.videos.clear();
    const queued = [...this.backlog];
    this.backlog.clear();
    for (const call of queued) {
      if (call.kind === "frame") this.frame(() => this.dispatch(call));
      else this.timeout(() => this.dispatch(call), 0);
    }
  }
}

const motion = host[controllers] ??= new PageMotion();
export const originalSetTimeout = motion.timeout;
export const originalSetInterval = motion.interval;
export const originalRequestAnimationFrame = motion.frame;
export const installAnimationFreeze = () => motion.install();
export const freeze = () => motion.freeze();
export const unfreeze = () => motion.resume();
