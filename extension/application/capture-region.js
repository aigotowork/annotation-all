(() => {
  function rectangle(start, end) {
    return {
      x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
      width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y),
    };
  }

  async function crop(dataUrl, region, viewport) {
    if (!region) return dataUrl;
    const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (char) => char.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    try {
      const scaleX = bitmap.width / viewport.width;
      const scaleY = bitmap.height / viewport.height;
      const left = Math.floor(region.x * scaleX);
      const top = Math.floor(region.y * scaleY);
      const width = Math.min(bitmap.width, Math.ceil((region.x + region.width) * scaleX)) - left;
      const height = Math.min(bitmap.height, Math.ceil((region.y + region.height) * scaleY)) - top;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(bitmap, left, top, width, height, 0, 0, width, height);
      return canvas.toDataURL("image/png");
    } finally {
      bitmap.close();
    }
  }

  globalThis.AnnotationCaptureRegion = { rectangle, crop };
})();
