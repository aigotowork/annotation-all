/**
 * Document-side clipboard adapter for the management console.
 * Kept separate from domain/workspace logic so Storybook fixtures can inject a mock port.
 */
export async function copyTextToClipboard(text) {
  if (typeof text !== "string" || !text.length) {
    throw new Error("没有可复制的内容");
  }
  if (!navigator.clipboard?.writeText) {
    throw new Error("当前环境不支持自动写入剪贴板，请使用 Markdown 预览手动复制");
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    throw new Error("写入剪贴板失败，已在 Markdown 预览中准备好内容，请点击复制或手动复制");
  }
}
