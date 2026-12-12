import type { Preview } from "@storybook/react-vite";
import { withThemeByDataAttribute } from "@storybook/addon-themes";
import "../ui/design-system/tokens.scss";
import "./preview.css";
import "../ui/stories/fixtures/stories.css";

const preview: Preview = {
  tags: ["autodocs"],
  globalTypes: {
    canvasChrome: {
      description: "画布中的测试与调试控件",
      toolbar: {
        icon: "browser",
        dynamicTitle: true,
        items: [
          { value: "clean", title: "纯净画布" },
          { value: "inspect", title: "调试壳" },
        ],
      },
    },
    interactionPlayback: {
      description: "手动操作初始状态，或显式运行场景脚本",
      toolbar: {
        icon: "play",
        dynamicTitle: true,
        items: [
          { value: "manual", title: "手动操作" },
          { value: "scripted", title: "运行场景脚本" },
        ],
      },
    },
  },
  decorators: [(Story, context) => {
    const chrome = context.globals.canvasChrome ?? "clean";
    document.documentElement.dataset.canvasChrome = chrome;
    return <div data-canvas-chrome={chrome}><Story /></div>;
  }, withThemeByDataAttribute({
    themes: { light: "light", dark: "dark" },
    defaultTheme: "dark",
    attributeName: "data-theme",
  })],
  parameters: {
    layout: "fullscreen",
    htmlLang: "zh-CN",
    docs: {
      lang: "zh-CN",
      canvas: { sourceState: "hidden" },
      story: { autoplay: false, inline: false, height: "720px" },
      codePanel: true,
    },
    controls: { expanded: true, sort: "requiredFirst" },
    viewport: {
      options: {
        mobile: { name: "Mobile · 390 × 844", styles: { width: "390px", height: "844px" } },
        tablet: { name: "Tablet · 768 × 1024", styles: { width: "768px", height: "1024px" } },
        desktop: { name: "Desktop · 1440 × 1000", styles: { width: "1440px", height: "1000px" } },
      },
    },
    backgrounds: {
      options: {
        surface: { name: "ba-surface", value: "var(--ba-surface)" },
        subtle: { name: "ba-surface-subtle", value: "var(--ba-surface-subtle)" },
      },
    },
    a11y: { test: "error" },
    options: { storySort: { order: ["00-Guide", "01-Design-System", "02-Overlay-Components", "03-User-Journeys"] } },
  },
  initialGlobals: { canvasChrome: "clean", interactionPlayback: "manual", backgrounds: { value: "surface" }, a11y: { manual: true } },
};
export default preview;
