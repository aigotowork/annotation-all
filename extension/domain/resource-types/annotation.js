import { ResourceType, text } from "./contract.js";
import { validateLayout } from "./web.js";

export const annotation = new ResourceType("批注", ({ body, feedbackId, page }) => {
  text(body, "批注正文");
  if (feedbackId !== undefined) text(feedbackId, "反馈标识", 128);
  validateLayout(page);
},
  ({ body, label }) => body || (label ? "批注 " + label : ""), [], null,
  ({ body, label, page, pageIndex }) => ({ body, label, page, pageIndex }));
