import { useEffect, useRef, useState } from "react";
import "../../../extension/domain/random-id-runtime.js";
import "../../../extension/infrastructure/document-objects.js";
import "../../../extension/overlay-style.js";
import "../../../extension/image-editor-style.js";
import "../../../extension/image-editor-canvas.js";
import "../../../extension/image-editor.js";

export function ImageEditorHarness({ broken = false, edited = false }: { broken?: boolean; edited?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState("");
  useEffect(() => {
    const root = host.current!.shadowRoot ?? host.current!.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = globalThis.annotationOverlayStyles;
    root.append(style);
    const canvas = document.createElement("canvas");
    canvas.width = 960; canvas.height = 600;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#f5f5f5"; context.fillRect(0, 0, 960, 600);
    context.fillStyle = "#171717"; context.font = "28px system-ui"; context.fillText("Order #20261207-081 · 待发货", 60, 110);
    context.fillStyle = "#ffffff"; context.fillRect(40, 160, 880, 360);
    context.strokeStyle = "#d5dbe3"; context.strokeRect(40, 160, 880, 360);
    context.fillStyle = "#171717"; context.font = "22px system-ui";
    context.fillText("订单信息", 64, 204);
    context.font = "18px system-ui"; context.fillStyle = "#596575";
    context.fillText("目的地 · 新加坡 Orchard", 64, 252);
    context.fillText("更新于今天 10:24", 64, 288);
    context.fillStyle = "#fff0c2"; context.fillRect(660, 222, 180, 48);
    context.fillStyle = "#795600"; context.fillText("待发货", 718, 253);
    context.strokeStyle = "#3c82f7"; context.setLineDash([6, 6]);
    context.strokeRect(620, 210, 244, 76); context.setLineDash([]);
    context.fillStyle = "#3c82f7"; context.fillText("检查状态与订单信息的间距", 64, 420);
    const editor = globalThis.annotationImageEditor.open(root, {
      screenshot: { dataUrl: broken ? "data:image/png;base64,broken" : canvas.toDataURL() },
      imageReview: edited ? { marks: [{ tool: "rect", color: "#e32120", points: [{ x: 40, y: 60 }, { x: 620, y: 140 }] }], description: { body: "调整订单状态间距" } } : undefined,
    }, { onSave: () => setResult("图片反馈已保存 · fixture only"), onClose: () => setResult("已关闭截图编辑") });
    return () => { editor.cancel(); root.replaceChildren(); };
  }, [broken, edited]);
  return <><div ref={host} /><output data-story-harness="true" role="status">{result}</output></>;
}
