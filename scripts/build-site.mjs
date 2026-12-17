import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { createHash } from "node:crypto";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, "dist/site");
const { version } = JSON.parse(readFileSync(join(root, "extension/manifest.json"), "utf8"));
const filename = `annotation-all-chrome-v${version}.zip`;
const releaseUrl = `https://github.com/aigotowork/annotation-all/releases/download/v${version}/${filename}`;
const checksum = "8c392e9cf2ea8ee502a9225f0f3c03a3f1f396a884e541edc54b021f8c252b21";

async function releasePackage() {
  if (process.env.ANNOTATION_ZIP) return readFileSync(process.env.ANNOTATION_ZIP);
  const response = await fetch(releaseUrl);
  if (!response.ok) throw new Error(`Cannot download ${filename}: ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

const archive = await releasePackage();
if (createHash("sha256").update(archive).digest("hex") !== checksum) {
  throw new Error(`Unexpected checksum for ${filename}`);
}

rmSync(output, { recursive: true, force: true });
mkdirSync(join(output, "docs"), { recursive: true });
mkdirSync(join(output, "brand"), { recursive: true });
mkdirSync(join(output, "downloads"), { recursive: true });
writeFileSync(join(output, "downloads", filename), archive);

function copy(source, destination) {
  cpSync(join(root, source), join(output, destination), { recursive: true });
}

copy("site/assets", "assets");
copy("assets/video", "assets/video");
copy("site/app.js", "app.js");
copy("site/styles.css", "styles.css");
copy("docs/docs-site/style.css", "docs/style.css");
copy("brand/logo", "brand/logo");
copy("brand/brand-guidelines.md", "brand/brand-guidelines.md");
copy("brand/design-tokens.css", "brand/design-tokens.css");
copy("brand/brand-sheet.html", "brand/index.html");

// Keep repository-relative links usable when opening the source HTML directly.
const home = readFileSync(join(root, "site/index.html"), "utf8")
  .replaceAll(releaseUrl, `downloads/${filename}`)
  .replaceAll("../assets/video/", "assets/video/")
  .replaceAll("../docs/docs-site/index.html", "docs/index.html")
  .replaceAll("../brand/brand-sheet.html", "brand/index.html")
  .replaceAll("../brand/brand-guidelines.md", "brand/brand-guidelines.md")
  .replaceAll("../brand/design-tokens.css", "brand/design-tokens.css");
const docs = readFileSync(join(root, "docs/docs-site/index.html"), "utf8")
  .replaceAll(releaseUrl, `../downloads/${filename}`)
  .replaceAll("../../site/index.html", "../index.html")
  .replaceAll("../../brand/", "../brand/")
  .replaceAll('href="../QUICKSTART.md"', 'href="#quickstart"')
  .replaceAll('href="../ARCHITECTURE.md"', 'href="#architecture"')
  .replaceAll('href="../feedback-delivery.md"', 'href="#agent"')
  .replaceAll('href="../../CONTRIBUTING.md"', 'href="#contributing"')
  .replaceAll('href="../../SECURITY.md"', 'href="#security"');
writeFileSync(join(output, "index.html"), home);
writeFileSync(join(output, "docs/index.html"), docs);
