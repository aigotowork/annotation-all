import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, FileText, Paperclip, X } from "lucide-react";
import { useEnsureStyles } from "../design-system/index.ts";
import { evidenceSize } from "../../extension/domain/annotation-evidence.js";
import { appendEvidence } from "./evidence.js";
import { css } from "./evidence.scss";

export function EvidenceEditor({ editor, onUpdate, readOnly, children, run = operation => operation(), onOpen = /** @type {Function | undefined} */ (undefined) }) {
  const { resource, savedEvidence = [] } = editor;
  const items = resource.evidence?.map(item => item.localId ? savedEvidence.find(old => old.localId === item.localId) : item)
    .filter(Boolean) ?? savedEvidence;
  const styles = useEnsureStyles("library-evidence", css);
  const input = useRef(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const disabled = readOnly || reading;
  const draft = list => ({ ...resource, evidence: list.map(item => item.localId ? { localId: item.localId } : item) });

  function add(files) {
    if (disabled || !files.length) return;
    setError("");
    async function read() {
      setReading(true);
      try { onUpdate(draft(await appendEvidence(items, files))); }
      catch (err) { setError(err.message); }
      finally { setReading(false); }
    }
    void run(read);
  }
  function transfer(event) {
    const data = event.clipboardData ?? event.dataTransfer;
    if (!data.files.length) return;
    event.preventDefault();
    add(Array.from(data.files));
  }
  function change(index, offset) {
    const next = items.slice();
    const [item] = next.splice(index, 1);
    if (offset) next.splice(index + offset, 0, item);
    setError("");
    onUpdate(draft(next));
  }

  return <div className="annotation-evidence" ref={styles} onPaste={transfer} onDrop={transfer}
    onDragOver={event => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}>
    {children}
    <section aria-label="批注附件">
      <div className="evidence-tools">
        <button type="button" disabled={disabled} onClick={() => input.current.click()}>
          <Paperclip size={15}/>添加附件
        </button>
        <input hidden type="file" multiple aria-label="选择图片或文件" ref={input} disabled={disabled}
          onChange={event => { add(Array.from(event.target.files)); event.target.value = ""; }}/>
        <span role="status">{reading ? "正在读取附件…" : `可粘贴或拖入图片和文件 · ${items.length}/5 · 单个 2 MiB，合计 6 MiB`}</span>
      </div>
      {error && <p role="alert">{error}</p>}
      {items.length > 0 && <ol>{items.map(({ kind, data, localId, linked }, index) => {
        const name = data.name || "未命名附件";
        return <li key={localId ?? `${index}:${name}`}>
          {kind === "image" ? <img alt={name} src={`data:${data.mimeType};base64,${data.content}`}/> : <FileText size={22}/>}
          <span>{localId && onOpen ? <button type="button" disabled={disabled}
            onClick={() => onOpen({ address: editor.snapshot.children.find(child => child.address.localPath.at(-1) === localId).address })}>
            {name}
          </button> : name}<small>{Math.ceil(evidenceSize(data) / 1024)} KiB{linked && " · 含关联素材，无法移除"}</small></span>
          <button type="button" aria-label={`上移 ${name}`} disabled={disabled || index === 0} onClick={() => change(index, -1)}><ArrowUp size={16}/></button>
          <button type="button" aria-label={`下移 ${name}`} disabled={disabled || index === items.length - 1} onClick={() => change(index, 1)}><ArrowDown size={16}/></button>
          <button type="button" aria-label={`移除 ${name}`} disabled={disabled || linked} onClick={() => change(index, 0)}><X size={16}/></button>
        </li>;
      })}</ol>}
    </section>
  </div>;
}
