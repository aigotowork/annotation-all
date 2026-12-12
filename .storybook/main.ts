import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  stories: ["../ui/stories/**/*.mdx", "../ui/stories/**/*.stories.@(ts|tsx)"],
  framework: { name: "@storybook/react-vite", options: {} },
  viteFinal: async (config) => ({
    ...config,
    resolve: { ...config.resolve, dedupe: ["react", "react-dom"] },
    optimizeDeps: { ...config.optimizeDeps, include: [...(config.optimizeDeps?.include ?? []), "react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "react-dom/client", "storyfeedback/preview", "react-markdown"] },
    server: { ...config.server, hmr: false },
    esbuild: { ...config.esbuild, jsx: "automatic" },
    plugins: [...(config.plugins ?? []), {
      name: "extension-scss-css-export",
      enforce: "post",
      transform(code: string, id: string) {
        if (!/\.scss(?:$|\?)/.test(id) || code.includes("export const css")) return null;
        return `${code}\nexport const css = "";`;
      },
    }],
  }),
  addons: ["@storybook/addon-docs", "@storybook/addon-vitest", "@storybook/addon-themes", "@storybook/addon-a11y", "storyfeedback"],
};
export default config;
