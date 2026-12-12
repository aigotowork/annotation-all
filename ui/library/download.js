function download(data, name, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBinary(content, name, mimeType) {
  const bytes = Uint8Array.from(atob(content), (char) => char.charCodeAt(0));
  download(bytes, name, mimeType);
}

export function downloadGraph(graph, name) {
  download(JSON.stringify(graph, null, 2), `${name}.json`, "application/json");
}

export function downloadDraft(resource) { downloadGraph(resource, "annotation-draft"); }

export async function downloadLatest(library) {
  const graph = await library.latestPage();
  if (!graph) throw new Error("还没有保存的反馈");
  const image = graph.resources.findLast(({ address, kind, data }) =>
    address.rootId === graph.entry.rootId && kind === "image" && data.captured);
  if (image) downloadBinary(image.data.content, "annotation-all.png", "image/png");
  downloadGraph(graph, "annotation-all");
}
