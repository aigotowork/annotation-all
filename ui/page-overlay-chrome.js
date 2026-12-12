import { createElement, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { ToolbarOverlay, toolbarOverlayCss } from "./overlay/toolbar/ToolbarOverlay";
import { ComponentStructureOverlay, structureOverlayCss } from "./overlay/structure/ComponentStructureOverlay";
import { ShareFeedbackDialog } from "./overlay/dialogs/ShareFeedbackDialog";
import { DiagnosticDialog } from "./overlay/dialogs/DiagnosticDialog";
import { dialogsCss } from "./overlay/dialogs/styles";

class OverlayChromeShell {
  #root;
  #container;
  #state;
  #actions;
  #share = false;
  #sending = true;
  #diagnostic = null;

  constructor(root, actions) {
    this.#actions = actions;
    if (!root.querySelector("[data-ba-chrome-styles]")) {
      const style = root.ownerDocument.createElement("style");
      style.dataset.baChromeStyles = "";
      style.textContent = [toolbarOverlayCss, structureOverlayCss, dialogsCss].join("\n");
      root.append(style);
    }
    this.#container = root.ownerDocument.createElement("div");
    this.#container.dataset.baChromeRoot = "";
    root.append(this.#container);
    this.#root = createRoot(this.#container);
  }

  render(state = this.#state) {
    this.#state = state;
    if (!state) return;
    const modal = this.isDialogOpen();
    flushSync(() => this.#root.render(createElement(Fragment, null,
      createElement("div", { inert: modal || undefined },
        createElement(ToolbarOverlay, { model: state.toolbar, actions: this.#actions.toolbar }),
        createElement(ComponentStructureOverlay, { model: state.structure, actions: this.#actions.structure })),
      createElement(ShareFeedbackDialog, { open: this.#share, darkMode: state.toolbar.darkMode,
        workspace: state.draft, sending: this.#sending,
        policy: { react: state.toolbar.settings.includeReact, images: state.toolbar.settings.includeImages },
        onClose: () => this.closeDialogs(), onConfirm: (options) => { this.closeDialogs(); this.#actions.onShare(options); },
        onSave: () => { this.closeDialogs(); this.#actions.onSave(); } }),
      createElement(DiagnosticDialog, { open: Boolean(this.#diagnostic), darkMode: state.toolbar.darkMode,
        title: this.#diagnostic?.title ?? "", content: this.#diagnostic?.content ?? "", onClose: () => this.closeDialogs() }),
    )));
  }

  focusControl(key) { this.#container.querySelector(`[data-ba-control="${key}"]`)?.focus(); }
  toolbarBounds() { return this.#container.querySelector("[data-ba-toolbar]")?.getBoundingClientRect(); }
  isDialogOpen() { return this.#share || Boolean(this.#diagnostic); }
  openShare(sending = true) { this.#diagnostic = null; this.#sending = sending; this.#share = true; this.render(); }
  openDiagnostic(title, content) { this.#share = false; this.#diagnostic = { title, content }; this.render(); }
  closeDialogs() { this.#share = false; this.#diagnostic = null; this.render(); }
  unmount() { flushSync(() => this.#root.unmount()); this.#container.remove(); }
}

globalThis.AnnotationOverlayChrome = Object.freeze({ OverlayChromeShell });
