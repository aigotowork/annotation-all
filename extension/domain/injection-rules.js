export class InjectionSite {
  constructor(input) {
    const value = typeof input === "string" ? input.trim() : "";
    let url;
    try { url = new URL(value.includes("://") ? value : `https://${value}`); }
    catch { throw new Error("请输入有效的网站地址，例如 https://example.com"); }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.hostname.includes("*") ||
        /[?#@]/.test(value) || url.pathname !== "/" || !url.hostname || value.includes("\\")) {
      throw new Error("请填写 HTTP 或 HTTPS 网站根地址，不含路径、账号或通配符");
    }
    this.origin = url.origin;
    this.pattern = `${url.protocol}//${url.hostname}/*`;
    Object.freeze(this);
  }
}

export class InjectionRules {
  #sites;
  constructor(origins = []) {
    this.#sites = new Map();
    for (const value of origins) {
      const site = new InjectionSite(value);
      this.#sites.set(site.origin, site);
    }
  }
  get origins() { return [...this.#sites.keys()].sort(); }
  match(value) {
    try {
      const url = new URL(value);
      if (/^https?:$/.test(url.protocol)) return this.#sites.get(url.origin);
    } catch { return undefined; }
  }
  add(site) { return new InjectionRules([...this.origins, site.origin]); }
  remove(site) { return new InjectionRules(this.origins.filter(value => value !== site.origin)); }
}
