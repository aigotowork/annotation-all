import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, "dist/site");

rmSync(output, { recursive: true, force: true });
mkdirSync(join(output, "docs"), { recursive: true });
mkdirSync(join(output, "brand"), { recursive: true });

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
  .replaceAll("../assets/video/", "assets/video/")
  .replaceAll("../docs/docs-site/index.html", "docs/index.html")
  .replaceAll("../brand/brand-sheet.html", "brand/index.html")
  .replaceAll("../brand/brand-guidelines.md", "brand/brand-guidelines.md")
  .replaceAll("../brand/design-tokens.css", "brand/design-tokens.css");
const docs = readFileSync(join(root, "docs/docs-site/index.html"), "utf8")
  .replaceAll("../../site/index.html", "../index.html")
  .replaceAll("../../brand/", "../brand/")
  .replaceAll('href="../QUICKSTART.md"', 'href="#quickstart"')
  .replaceAll('href="../ARCHITECTURE.md"', 'href="#architecture"')
  .replaceAll('href="../MCP-AGENT-GUIDE.md"', 'href="#mcp"')
  .replaceAll('href="../../CONTRIBUTING.md"', 'href="#contributing"')
  .replaceAll('href="../../SECURITY.md"', 'href="#security"');
writeFileSync(join(output, "index.html"), home);
writeFileSync(join(output, "docs/index.html"), docs);
