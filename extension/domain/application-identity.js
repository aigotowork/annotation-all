const appIdPattern = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,126}[A-Za-z0-9])?$/;

export class ApplicationIdentity {
  constructor({ schemaVersion, appId, displayName, projectId = "" } = {}) {
    if (schemaVersion !== 1) throw new Error("appinfo.schemaVersion 必须为 1");
    if (typeof appId !== "string" || !appIdPattern.test(appId)) throw new Error("appinfo.appId 必须是稳定的字母数字标识");
    if (typeof displayName !== "string" || !displayName.trim() || displayName.length > 120) throw new Error("appinfo.displayName 必须为 1–120 个字符");
    if (typeof projectId !== "string" || projectId.length > 120 || (projectId && !appIdPattern.test(projectId))) {
      throw new Error("appinfo.projectId 必须是有效的子项目标识");
    }
    this.schemaVersion = 1;
    this.appId = appId;
    this.displayName = displayName.trim();
    this.projectId = projectId;
    Object.freeze(this);
  }

  static from(value) {
    if (value == null) return null;
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("window.appinfo 必须是对象");
    return new ApplicationIdentity(value);
  }

  get key() { return JSON.stringify([this.appId, this.projectId]); }
  snapshot() { return { schemaVersion: this.schemaVersion, appId: this.appId, displayName: this.displayName, projectId: this.projectId }; }
}
