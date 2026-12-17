import { ResourceType, point, requireValue, text, title } from "./contract.js";
import { LayoutDraft } from "../layout-draft.js";

export function validateLayout(page) { if (page?.layout !== undefined) new LayoutDraft(page.layout); }

function http(value) {
  let address;
  try { address = new URL(value); } catch { throw new Error("网页地址无效"); }
  requireValue(["http:", "https:"].includes(address.protocol), "网页地址无效");
}

export const webTypes = {
  "page-feedback": new ResourceType("页面反馈", (page) => {
    http(page.url);
    validateLayout(page);
    for (const child of page.pages ?? []) validateLayout(child);
  }, title, [], null,
    ({ title, url, viewport, pages, strokes, layout, appinfo }) => ({ page: { title, url, viewport, strokes, layout, appinfo }, pages })),
  "dom-element": new ResourceType("网页元素", ({ url, locators, observed, component, details, diagnostic }) => {
    http(url);
    requireValue(Array.isArray(locators) && locators.length > 0 && locators.every(({ strategy, value }) =>
      ["css", "id"].includes(strategy) && typeof value === "string" && value.length), "元素定位无效");
    text(observed?.tag, "元素标签", 255);
    if (observed.textExcerpt !== undefined) text(observed.textExcerpt, "元素文本", 240);
    if (observed.accessibleName !== undefined) text(observed.accessibleName, "元素名称", 240);
    if (component !== undefined) {
      text(component?.name, "组件名称", 120);
      requireValue(Array.isArray(component.componentPath) && component.componentPath.length > 0 && component.componentPath.length <= 60, "组件路径无效");
      for (const name of component.componentPath) text(name, "组件名称", 120);
      if (component.source !== null) text(component.source, "组件来源", 1024);
    }
    if (details !== undefined) {
      requireValue(details && typeof details === "object" && Array.isArray(details.classes) &&
        details.attributes && typeof details.attributes === "object" && details.computedStyle && typeof details.computedStyle === "object" &&
        details.properties && typeof details.properties === "object", "元素详细信息无效");
    }
    if (diagnostic !== undefined) requireValue(diagnostic && diagnostic.version === 1 && Array.isArray(diagnostic.nodes), "React 诊断信息无效");
  }, ({ observed }) => observed.textExcerpt || observed.accessibleName || observed.tag, [], null,
     ({ locators, observed, component }) => ({ location: true, name: [observed.tag, observed.textExcerpt && JSON.stringify(observed.textExcerpt)].filter(Boolean).join(" "),
       fields: { Location: locators.find(({ strategy }) => strategy === "css")?.value,
         Position: formatPosition(observed.rect), Context: observed.textExcerpt || observed.accessibleName,
         React: component?.componentPath.join(" › "), Source: component?.source } })),
  "react-component": new ResourceType("React 组件", ({ name, source }) => {
    text(name, "组件名称", 120);
    requireValue(name.trim().length > 0, "请输入组件名称");
    if (source !== undefined) text(source, "组件来源", 2048);
  }, title, [], null, ({ name, source }) => ({ name, location: true, fields: { React: name, Source: source } })),
  "http-link": new ResourceType("链接", ({ url }) => http(url), title, [], null,
    ({ url }) => ({ fields: { URL: url } })),
  text: new ResourceType("文本", (data) => text(data.text, "文本"), (data) => data.text, [], null,
    ({ text }) => ({ body: text })),
  "viewport-point": new ResourceType("页面位置", (data) => { http(data.url); point(data.point); }, title, [], null,
    ({ point }) => ({ location: true, fields: { Position: formatPosition(point) } })),
};

function formatPosition(rect) {
  if (!Number.isFinite(rect?.x) || !Number.isFinite(rect?.y)) return;
  const size = Number.isFinite(rect.width) && Number.isFinite(rect.height)
    ? ` (${Math.round(rect.width)}×${Math.round(rect.height)}px)` : "";
  return `${Math.round(rect.x)}px, ${Math.round(rect.y)}px${size}`;
}
