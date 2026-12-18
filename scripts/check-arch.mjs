import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const errors = [];

function check(condition, message) {
  if (!condition) errors.push(message);
}

function read(rel) {
  return readFileSync(resolve(root, rel), "utf8");
}

function lineCount(rel) {
  return read(rel).split("\n").length;
}

// 1. Single version source alignment
const pkg = JSON.parse(read("package.json"));
const manifest = JSON.parse(read("extension/manifest.json"));
const pluginPkg = JSON.parse(read("opencode-plugin/package.json"));
check(
  pkg.version === manifest.version && pkg.version === pluginPkg.version,
  `Version mismatch: package.json=${pkg.version}, manifest.json=${manifest.version}, opencode-plugin=${pluginPkg.version}`,
);

// 2. Clean lockfile (no private mirror URLs)
const lockfile = read("package-lock.json");
check(!lockfile.includes("mirrors.tencent.com"), "package-lock.json contains private registry mirror URLs");

// 3. No hardcoded temporary test machine IPs or stale MCP/Webhook site copy
for (const file of ["docs/deployment-docker.md", "site/index.html", "site/app.js"]) {
  const text = read(file);
  check(!text.includes("192.168.10.9"), `${file} contains hardcoded test machine IP 192.168.10.9`);
}
for (const file of ["site/index.html", "site/app.js"]) {
  const text = read(file).replace(/assets\/images\/[\w.-]+/g, "");
  check(!/\b(MCP|Webhook)\b/i.test(text), `${file} still contains legacy MCP/Webhook narrative`);
}

// 4. Module size guardrails against monolith regression
const sizeLimits = [
  ["extension/annotator.js", 1700],
  ["extension/image-editor.js", 700],
  ["server/agent-api.mjs", 250],
];
for (const [file, maxLines] of sizeLimits) {
  const lines = lineCount(file);
  check(lines <= maxLines, `${file} has ${lines} lines (limit: ${maxLines})`);
}

// 5. Required contracts, store review doc, and governance workbench
for (const required of [
  "extension/page-api.d.ts",
  "docs/contracts/target-evidence-contract.md",
  "docs/chrome-web-store-review.md",
  ".pm/charter.md",
  ".pm/roadmap.md",
  ".pm/tasks.md",
  ".pm/backlog.md",
]) {
  check(existsSync(resolve(root, required)), `Missing required contract/governance file: ${required}`);
}

if (errors.length) {
  console.error("Architecture fitness check failed:");
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(`Architecture fitness check passed (v${pkg.version}, ${sizeLimits.length} size budgets, 0 regressions).`);
