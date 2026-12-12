(() => {
  if (globalThis.AnnotationDeliveryAdapters) return;

  function screenshotBlob(bundle) {
    const base64 = bundle.screenshot.dataUrl.split(",")[1];
    return new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type: "image/png" });
  }

  function download(blob, name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  class BrowserDownloadDestination {
    image(bundle) { download(screenshotBlob(bundle), "annotation-all.png"); }
  }

  class ImageClipboardDestination {
    publish(bundle) {
      if (!navigator.clipboard?.write || typeof ClipboardItem !== "function") {
        throw new Error("此网页不支持复制图片，请下载 PNG");
      }
      const image = Promise.resolve(bundle).then(screenshotBlob);
      return navigator.clipboard.write([new ClipboardItem({ "image/png": image })]);
    }
  }

  globalThis.AnnotationDeliveryAdapters = Object.freeze({
    BrowserDownloadDestination, ImageClipboardDestination,
  });
})();
