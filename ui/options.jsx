import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { randomId } from "../extension/domain/random-id.js";
import { BrowserLibrary } from "../extension/infrastructure/browser-library.js";
import { SiteSettings } from "./library/site-settings.jsx";
import { css as tokens } from "./design-system/tokens.scss";

const sites = {
  async request(action, origin) {
    const result = await chrome.runtime.sendMessage({ type: "annotation.sites", action, origin });
    if (!result?.ok) throw new Error(result?.error || "无法连接扩展后台");
    return result.value;
  },
  subscribe(refresh) {
    const changed = (changes, area) => { if (area === "local" && changes.annotationInjectionOrigins) refresh(); };
    chrome.storage.onChanged.addListener(changed);
    return () => chrome.storage.onChanged.removeListener(changed);
  },
};

function LibrarySettings() {
  const [saved, setSaved] = useState(null);
  const [port, setPort] = useState("4400");
  const [includeImages, setIncludeImages] = useState(true);
  const [includeReact, setIncludeReact] = useState(true);
  const [confirmBeforeSend, setConfirmBeforeSend] = useState(false);
  const [autoSubmit, setAutoSubmit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    async function load() {
      try {
        const {
          annotationServerPort = 4400,
          annotationIncludeImages = true,
          annotationIncludeReact = true,
          annotationConfirmBeforeSend = false,
          annotationAutoSubmit = false,
        } = await chrome.storage.local.get([
          "annotationServerPort",
          "annotationIncludeImages",
          "annotationIncludeReact",
          "annotationConfirmBeforeSend",
          "annotationAutoSubmit",
        ]);
        setSaved({
          port: annotationServerPort,
          includeImages: annotationIncludeImages,
          includeReact: annotationIncludeReact,
          confirmBeforeSend: annotationConfirmBeforeSend,
          autoSubmit: annotationAutoSubmit,
        });
        setPort(String(annotationServerPort));
        setIncludeImages(annotationIncludeImages);
        setIncludeReact(annotationIncludeReact);
        setConfirmBeforeSend(annotationConfirmBeforeSend);
        setAutoSubmit(annotationAutoSubmit);
      } catch { setStatus("无法读取素材库设置"); }
    }
    void load();
  }, []);

  async function save(event) {
    event.preventDefault();
    const nextPort = Number(port);
    if (!Number.isInteger(nextPort) || nextPort < 1 || nextPort > 65535) {
      setStatus("端口必须在 1–65535 之间");
      return;
    }
    setBusy(true);
    try {
      const portChanged = nextPort !== saved.port;
      const changed = portChanged ||
        includeImages !== saved.includeImages ||
        includeReact !== saved.includeReact ||
        confirmBeforeSend !== saved.confirmBeforeSend ||
        autoSubmit !== saved.autoSubmit;
      if (changed) {
        await chrome.storage.local.set({
          annotationServerPort: nextPort,
          annotationIncludeImages: includeImages,
          annotationIncludeReact: includeReact,
          annotationConfirmBeforeSend: confirmBeforeSend,
          annotationAutoSubmit: autoSubmit,
          ...(portChanged && { annotationLibrarySelection: randomId() }),
        });
        setSaved({ port: nextPort, includeImages, includeReact, confirmBeforeSend, autoSubmit });
        setPort(String(nextPort));
      }
      setStatus(portChanged ? "已保存服务器端口，请重新打开已有的标注会话和素材库标签页。" : changed ? "已保存" : "设置未变化");
    } catch { setStatus("无法保存素材库设置"); }
    finally { setBusy(false); }
  }

  async function resetLocalReplica() {
    if (!window.confirm("清空插件本地所有数据、草稿与旧库绑定，并重新绑定当前端口的服务器素材库？此操作不可撤销。")) return;
    setBusy(true);
    try {
      const connection = new BrowserLibrary(chrome.runtime);
      const state = await connection.resetLocalReplica();
      setStatus(state?.error ? `已清空本地数据，但同步失败：${state.error}` : "已清空插件本地数据并重新绑定当前服务器素材库。");
    } catch (error) {
      setStatus(error?.message || "重置插件本地数据失败");
    } finally {
      setBusy(false);
    }
  }

  return <main className="aa-settings">
    <style>{tokens}</style>
    <h1>Annotation All 设置</h1>
    <SiteSettings service={sites} />
    <h2>素材库与发送</h2>
    <p>批注先保存到插件，并自动同步到 <code>127.0.0.1</code> 上的素材库。服务器离线时可以继续批注。</p>
    <form onSubmit={save}>
      <label htmlFor="port">端口</label>{" "}
      <input id="port" type="number" min="1" max="65535" required value={port} disabled={saved === null || busy}
        onChange={(event) => setPort(event.target.value)} />{" "}
      <p><label><input type="checkbox" checked={includeImages} disabled={saved === null || busy}
        onChange={(event) => setIncludeImages(event.target.checked)} /> 发送时包含图片和文件</label></p>
      <p><label><input type="checkbox" checked={includeReact} disabled={saved === null || busy}
        onChange={(event) => setIncludeReact(event.target.checked)} /> 发送时包含详细 React 诊断</label></p>
      <p><label><input type="checkbox" checked={confirmBeforeSend} disabled={saved === null || busy}
        onChange={(event) => setConfirmBeforeSend(event.target.checked)} /> 发送前确认跨页范围</label></p>
      <p><label><input type="checkbox" checked={autoSubmit} disabled={saved === null || busy}
        onChange={(event) => setAutoSubmit(event.target.checked)} /> 保存页面反馈时自动发送（按上述发送策略）</label></p>
      <button disabled={saved === null || busy}>保存</button>
    </form>
    <p role="status" aria-live="polite">{status}</p>
    {saved && <p><a href={`http://127.0.0.1:${saved.port}/library/`} target="_blank" rel="noreferrer">打开服务器素材库</a></p>}
    <p><a href="library/index.html" target="_blank" rel="noreferrer">打开扩展素材库</a></p>
    <hr />
    <p>
      <button type="button" disabled={saved === null || busy} onClick={resetLocalReplica}>
        清空插件本地数据并重新绑定服务器
      </button>
    </p>
  </main>;
}

createRoot(document.querySelector("#options")).render(<LibrarySettings />);
