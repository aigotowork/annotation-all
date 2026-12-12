import http from "node:http";
import { createReadStream, existsSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("../.cache/storybook/", import.meta.url));
const output = fileURLToPath(new URL("../.cache/storybook-qa/", import.meta.url));
const stories = [
  "03-user-journeys-j3-nested-layout-wireframe--target-note-popover-open",
  "01-design-system-tokens-icons--dark-tokens-and-icons", "01-design-system-tokens-icons--light-tokens", "01-design-system-primitives--switch-states", "01-design-system-primitives--annotation-popup-edit",
  "02-overlay-components-toolbar--expanded-default", "02-overlay-components-toolbar--paused-state", "02-overlay-components-toolbar--layout-mode-wireframe", "02-overlay-components-componentstructure--inspected-two-levels", "02-overlay-components-componentstructure--focused-with-depth-controls", "02-overlay-components-layoutoverlay--page-mode-with-nested-container", "02-overlay-components-layoutoverlay--wireframe-mode", "02-overlay-components-dialogs--share-feedback-dialog-default", "02-overlay-components-dialogs--diagnostic-dialog-preview",
  "03-user-journeys-j1-toolbar-lifecycle--interactive-lifecycle", "03-user-journeys-j2-structure-to-annotate--inspect-and-annotate", "03-user-journeys-j3-nested-layout-wireframe--active-nested-canvas", "03-user-journeys-j3-nested-layout-wireframe--wireframe-canvas", "03-user-journeys-j4-copy-send-diagnostics--copy-send-and-inspect",
];
const server = http.createServer((request, response) => { if (request.url?.startsWith("/favicon")) { response.statusCode = 204; response.end(); return; } const requested = normalize(join(root, request.url === "/" ? "index.html" : request.url.split("?")[0])); if (!requested.startsWith(root) || !existsSync(requested) || !statSync(requested).isFile()) { response.statusCode = 404; response.end("Not found"); return; } response.setHeader("Content-Type", { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" }[extname(requested)] ?? "application/octet-stream"); createReadStream(requested).pipe(response); });
server.listen(0, "127.0.0.1", async () => { const port = server.address().port; mkdirSync(output, { recursive: true }); const browser = await chromium.launch({ channel: "chromium" }); const manifest = []; let failures = 0;
  for (const id of stories) { const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }); const errors = []; page.on("console", message => { if (message.type() === "error") errors.push(message.text()); }); page.on("pageerror", error => errors.push(error.message)); await page.goto(`http://127.0.0.1:${port}/iframe.html?id=${id}&viewMode=story`, { waitUntil: "networkidle" }); await page.screenshot({ path: join(output, `${id}.png`), fullPage: true }); await page.close(); failures += errors.length; manifest.push({ id, path: join(output, `${id}.png`), errors }); }
  await browser.close(); writeFileSync(join(output, "manifest.json"), JSON.stringify(manifest, null, 2)); server.close(); if (failures) { console.error(JSON.stringify(manifest.filter(item => item.errors.length), null, 2)); process.exitCode = 1; } else console.log(JSON.stringify(manifest, null, 2));
});
