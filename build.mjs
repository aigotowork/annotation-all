import { build, context } from "esbuild";
import { fileURLToPath } from "node:url";
import * as sass from "sass";
import postcss from "postcss";
import postcssModules from "postcss-modules";

export function scssModulesPlugin() {
  return {
    name: "scss-modules",
    setup(build) {
      build.onLoad({ filter: /\.scss$/ }, async (args) => {
        const { css: sassOutput, loadedUrls } = sass.compile(args.path);
        const watchFiles = loadedUrls.filter((url) => url.protocol === "file:").map(fileURLToPath);
        if (!args.path.endsWith(".module.scss")) {
          return {
            contents: `export const css = ${JSON.stringify(sassOutput)}; export default css;`,
            loader: "js",
            watchFiles,
          };
        }
        let classNames = {};
        const { css } = await postcss([
          postcssModules({
            getJSON(_, json) { classNames = json; },
            generateScopedName: "[name]__[local]___[hash:base64:5]",
          }),
        ]).process(sassOutput, { from: args.path });
        return {
          contents: `export const css = ${JSON.stringify(css)}; export default ${JSON.stringify(classNames)};`,
          loader: "js",
          watchFiles,
        };
      });
    },
  };
}

const options = {
  absWorkingDir: fileURLToPath(new URL(".", import.meta.url)),
  entryPoints: { library: "ui/library/index.jsx", options: "ui/options.jsx", picker: "ui/picker.jsx", layout: "ui/page-layout.js", "overlay-chrome": "ui/page-overlay-chrome.js" },
  outdir: "extension/ui-build",
  bundle: true,
  format: "iife",
  jsx: "automatic",
  loader: { ".css": "text" },
  target: "chrome120",
  minify: true,
  plugins: [scssModulesPlugin()],
};

if (process.argv.includes("--watch")) {
  await (await context(options)).watch();
  console.log("Watching Annotation All UI. Reload the extension to use the latest build.");
} else {
  await build(options);
}
