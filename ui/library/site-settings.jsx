import { useEffect, useState } from "react";
import { InjectionSite } from "../../extension/domain/injection-rules.js";
import { css as styles } from "./site-settings.scss";

export function SiteSettings({ service }) {
  const [sites, setSites] = useState(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const refresh = () => service.request("list").then(setSites, err => setError(err.message));
    refresh();
    return service.subscribe(refresh);
  }, [service]);

  async function change(action, value) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const site = new InjectionSite(value);
      if (action === "add" && sites.includes(site.origin)) return setNotice("该网站已启用");
      setSites(await service.request(action, site.origin));
      if (action === "add") setInput("");
      setNotice(action === "add" ? "已启用自动标注" : "已移除网站，刷新已打开的页面即可退出标注。");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <section className="site-settings" aria-labelledby="auto-title">
    <style>{styles}</style>
    <h2 id="auto-title">网站自动注入</h2>
    <p>打开以下网站时自动显示标注栏。仅匹配相同的协议、主机和端口。</p>
    <form onSubmit={event => { event.preventDefault(); void change("add", input); }}>
      <input aria-label="网站" aria-describedby="site-help" placeholder="https://example.com" inputMode="url"
        value={input} disabled={busy || !sites} onChange={event => { setInput(event.target.value); setError(""); setNotice(""); }}/>
      <button disabled={busy || !sites || !input.trim()}>添加网站</button>
    </form>
    <p id="site-help">填写网站根地址，例如 http://localhost:3000。</p>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!sites ? error ? <button onClick={() => service.request("list").then(setSites, err => setError(err.message))}>重试</button> : <p>正在读取网站…</p>
      : sites.length ? <ul aria-label="已启用自动注入的网站">{sites.map(origin => <li key={origin}>
        <span>{origin}</span><button type="button" aria-label={`移除 ${origin}`} disabled={busy} onClick={() => change("remove", origin)}>移除</button>
      </li>)}</ul> : <p>尚未添加网站</p>}
  </section>;
}
