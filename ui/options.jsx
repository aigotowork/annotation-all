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

function isValidServerHost(value) {
  if (value === "127.0.0.1" || value === "localhost") return true;
  const parts = value.split(".");
  if (parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) {
    const [a, b] = parts.map(Number);
    return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
  }
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.(?:local|lan))$/i.test(value);
}

function LibrarySettings() {
  const [saved, setSaved] = useState(null);
  const [host, setHost] = useState("127.0.0.1");
  const [port, setPort] = useState("4400");
  const [includeImages, setIncludeImages] = useState(true);
  const [includeReact, setIncludeReact] = useState(true);
  const [confirmBeforeSend, setConfirmBeforeSend] = useState(false);
  const [autoSubmit, setAutoSubmit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [status, setStatus] = useState("");
  const [connectionHint, setConnectionHint] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const {
          annotationServerHost = "127.0.0.1",
          annotationServerPort = 4400,
          annotationIncludeImages = true,
          annotationIncludeReact = true,
          annotationConfirmBeforeSend = false,
          annotationAutoSubmit = false,
        } = await chrome.storage.local.get([
          "annotationServerHost",
          "annotationServerPort",
          "annotationIncludeImages",
          "annotationIncludeReact",
          "annotationConfirmBeforeSend",
          "annotationAutoSubmit",
        ]);
        setSaved({
          host: annotationServerHost,
          port: annotationServerPort,
          includeImages: annotationIncludeImages,
          includeReact: annotationIncludeReact,
          confirmBeforeSend: annotationConfirmBeforeSend,
          autoSubmit: annotationAutoSubmit,
        });
        setHost(String(annotationServerHost));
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
    const cleanHost = host.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    if (!isValidServerHost(cleanHost)) {
      setStatus("服务器主机请填写 127.0.0.1 或局域网 IPv4（例如 192.168.10.4）");
      return;
    }
    const nextPort = Number(port);
    if (!Number.isInteger(nextPort) || nextPort < 1 || nextPort > 65535) {
      setStatus("端口必须在 1–65535 之间");
      return;
    }
    setBusy(true);
    try {
      const endpointChanged = nextPort !== saved.port || cleanHost !== saved.host;
      const changed = endpointChanged ||
        includeImages !== saved.includeImages ||
        includeReact !== saved.includeReact ||
        confirmBeforeSend !== saved.confirmBeforeSend ||
        autoSubmit !== saved.autoSubmit;
      if (changed) {
        await chrome.storage.local.set({
          annotationServerHost: cleanHost,
          annotationServerPort: nextPort,
          annotationIncludeImages: includeImages,
          annotationIncludeReact: includeReact,
          annotationConfirmBeforeSend: confirmBeforeSend,
          annotationAutoSubmit: autoSubmit,
          ...(endpointChanged && { annotationLibrarySelection: randomId() }),
        });
        setSaved({ host: cleanHost, port: nextPort, includeImages, includeReact, confirmBeforeSend, autoSubmit });
        setHost(cleanHost);
        setPort(String(nextPort));
      }
      setStatus(endpointChanged ? "已保存服务器端口与地址，请重新打开已有的标注会话和素材库标签页。" : changed ? "已保存" : "设置未变化");
    } catch { setStatus("无法保存素材库设置"); }
    finally { setBusy(false); }
  }

  async function testConnection() {
    const cleanHost = host.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    const nextPort = Number(port);
    if (!isValidServerHost(cleanHost) || !Number.isInteger(nextPort) || nextPort < 1 || nextPort > 65535) {
      setConnectionHint("请先填写有效的服务器主机（127.0.0.1、局域网 IPv4 或 *.local）与端口");
      return;
    }
    setTesting(true);
    setConnectionHint("正在检测服务连通性…");
    const started = performance.now();
    try {
      const response = await fetch(`http://${cleanHost}:${nextPort}/api/v1/agent/guides`, { signal: AbortSignal.timeout(4000) });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(payload?.value?.guides)) {
        throw new Error(payload?.error?.message || `HTTP ${response.status}`);
      }
      const ms = Math.max(1, Math.round(performance.now() - started));
      setConnectionHint(`连接正常（${ms} ms · ${payload.value.guides.length} 篇自托管指南就绪）`);
    } catch (error) {
      setConnectionHint(`无法连接 http://${cleanHost}:${nextPort}（${error?.message || "网络不可达"}）`);
    } finally {
      setTesting(false);
    }
  }

  async function resetLocalReplica() {
    setConfirmReset(false);
    setBusy(true);
    try {
      const connection = new BrowserLibrary(chrome.runtime);
      const state = await connection.resetLocalReplica();
      setStatus(state?.error ? `已清空本地数据，但同步失败：${state.error}` : "已清空插件本地数据并重新绑定当前服务器素材库。");
    } catch (error) {
      setStatus(error?.message || "重置插件本地数据失败");
    } finally { setBusy(false); }
  }

  return <main className="aa-settings">
    <style>{tokens}</style>
    <h1>Annotation All 设置</h1>
    <SiteSettings service={sites} />
    <h2>控制中心服务器与发送</h2>
    <p>批注先保存到插件，并自动同步到本机或局域网中的 Annotation All 控制中心（如 <code>192.168.10.4</code>）。服务器离线时可继续批注。</p>
    <form onSubmit={save}>
      <label htmlFor="host">服务器主机</label>{" "}
      <input id="host" type="text" required value={host} disabled={saved === null || busy}
        placeholder="127.0.0.1 或 192.168.10.4"
        onChange={(event) => setHost(event.target.value)} />{" "}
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
      <button disabled={saved === null || busy}>保存</button>{" "}
      <button type="button" className="aa-secondary-button" disabled={saved === null || busy || testing} onClick={() => void testConnection()}>
        {testing ? "检测中…" : "测试连接"}
      </button>
    </form>
    {connectionHint && <p role="status" aria-live="polite" className="aa-connection-hint">{connectionHint}</p>}
    <p role="status" aria-live="polite">{status}</p>
    {saved && <p><a href={`http://${saved.host}:${saved.port}/library/`} target="_blank" rel="noreferrer">打开服务器素材库</a></p>}
    <p><a href="library/index.html" target="_blank" rel="noreferrer">打开扩展素材库</a></p>
    <hr />
    {!confirmReset ? (
      <p>
        <button type="button" disabled={saved === null || busy} onClick={() => setConfirmReset(true)}>
          清空插件本地数据并重新绑定服务器
        </button>
      </p>
    ) : (
      <div className="aa-confirm-box" role="alert">
        <p>确认清空插件本地所有数据、草稿与旧库绑定并重新绑定当前服务器？此操作不可撤销。</p>
        <button type="button" className="aa-danger-button" disabled={busy} onClick={() => void resetLocalReplica()}>确认清空并重绑</button>{" "}
        <button type="button" disabled={busy} onClick={() => setConfirmReset(false)}>取消</button>
      </div>
    )}
  </main>;
}

createRoot(document.querySelector("#options")).render(<LibrarySettings />);
