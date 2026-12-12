import { InjectionSite, InjectionRules } from "../domain/injection-rules.js";

export class SiteActivation {
  #browser;
  #inject;
  #ready;

  constructor(browser, inject, ready) {
    this.#browser = browser;
    this.#inject = inject;
    this.#ready = ready;
  }

  #pending = Promise.resolve();

  async #read() {
    await this.#ready;
    const { annotationInjectionOrigins } = await this.#browser.storage.local.get("annotationInjectionOrigins");
    return new InjectionRules(annotationInjectionOrigins);
  }

  request(action, value) {
    const result = this.#pending.then(() => this.#change(action, value));
    this.#pending = result.catch(() => {});
    return result;
  }

  async #change(action, value) {
    const rules = await this.#read();
    const save = next => this.#browser.storage.local.set({ annotationInjectionOrigins: next.origins });
    if (action === "list") return rules.origins;
    const site = new InjectionSite(value);
    if (action === "remove") {
      const next = rules.remove(site);
      await save(next);
      return next.origins;
    }
    if (action !== "add") throw new Error("未知的网站操作");
    const next = rules.add(site);
    await save(next);
    const tabs = await this.#browser.tabs.query({ url: site.pattern });
    await Promise.all(tabs.filter(tab => tab.status === "complete" && tab.id && site.origin === next.match(tab.url)?.origin)
      .map(tab => this.open(tab.id, tab.url)));
    return next.origins;
  }

  async open(tabId, url) {
    try {
      const site = (await this.#read()).match(url);
      if (!site) return;
      // Bind all subsequent scripts to the exact top document, even across redirects.
      const [document] = await this.#browser.scripting.executeScript({ target: { tabId },
        func: () => ({ origin: location.origin, installed: Boolean(globalThis.annotationAllController) }) });
      if (document.result.origin !== site.origin || document.result.installed) return;
      const target = { tabId, documentIds: [document.documentId] };
      if ((await this.#read()).match(url)) await this.#inject(target, "activate");
    } catch (error) {
      if (!/No tab|No document|frame was removed|Frame with ID/i.test(error.message)) {
        console.warn("自动标注未启动", error);
        await this.#browser.action.setTitle({ tabId, title: "无法自动标注，请检查网站权限后刷新" }).catch(() => {});
      }
    }
  }
}
