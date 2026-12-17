import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const checkOnly = process.argv.includes("--check-versions");

function readJson(relPath) {
  return JSON.parse(readFileSync(join(root, relPath), "utf8"));
}

export function verifyVersions() {
  const pkg = readJson("package.json");
  const manifest = readJson("extension/manifest.json");
  const plugin = readJson("opencode-plugin/package.json");
  const expected = pkg.version;
  const mismatches = [];
  if (manifest.version !== expected) mismatches.push(`extension/manifest.json (${manifest.version} != ${expected})`);
  if (plugin.version !== expected) mismatches.push(`opencode-plugin/package.json (${plugin.version} != ${expected})`);
  if (mismatches.length) {
    throw new Error(`版本号不一致（基准 package.json@${expected}）：${mismatches.join(", ")}`);
  }
  return expected;
}

const version = verifyVersions();
if (checkOnly) {
  console.log(`Versions aligned: v${version}`);
  process.exit(0);
}

const buildMarker = join(root, "extension/ui-build/library.js");
if (!existsSync(buildMarker)) {
  execFileSync(process.execPath, [join(root, "build.mjs")], { cwd: root, stdio: "inherit" });
}

const outDir = join(root, "dist/releases");
mkdirSync(outDir, { recursive: true });
const filename = `annotation-all-chrome-v${version}.zip`;
const zipPath = join(outDir, filename);
rmSync(zipPath, { force: true });

execFileSync("zip", ["-r", "-q", zipPath, ".", "-x", "*.DS_Store"], {
  cwd: join(root, "extension"),
  stdio: "inherit",
});

const bytes = readFileSync(zipPath);
const sha256 = createHash("sha256").update(bytes).digest("hex");
writeFileSync(`${zipPath}.sha256`, `${sha256}  ${filename}\n`, "utf8");
writeFileSync(
  join(outDir, "manifest.json"),
  JSON.stringify({ version, filename, sha256, size: bytes.length, createdAt: new Date().toISOString() }, null, 2) + "\n",
  "utf8",
);

console.log(`Packaged ${filename} (${bytes.length} bytes, sha256: ${sha256})`);
