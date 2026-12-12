import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserLibrary } from "../extension/infrastructure/browser-library.js";
import { Catalog, createCatalogCache, entryLabel, addressKey } from "./catalog.jsx";
import catalogStyles from "./catalog.css" with { type: "text" };

class AnnotationMaterialPicker {
  #root;
  #cache = createCatalogCache();

  constructor(connection, onSelect) {
    this.connection = connection;
    this.onSelect = onSelect;
    this.element = document.createElement("div");
    this.element.hidden = true;
    const style = document.createElement("style");
    style.textContent = catalogStyles;
    this.mount = document.createElement("div");
    this.element.append(style, this.mount);
  }

  toggle() {
    if (!this.element.hidden) return this.close();
    this.element.hidden = false;
    this.#root = createRoot(this.mount);
    this.#root.render(<QueryClientProvider client={this.#cache}>
      <Catalog connection={this.connection} autoFocus onSelect={this.onSelect} />
    </QueryClientProvider>);
  }

  close() {
    this.element.hidden = true;
    this.#root?.unmount();
    this.#root = undefined;
  }

  dispose() {
    this.close();
    this.#cache.clear();
  }
}

globalThis.AnnotationMaterialUI ??= { BrowserLibrary, AnnotationMaterialPicker, entryLabel, addressKey };
