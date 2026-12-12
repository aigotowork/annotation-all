import { useState } from "react";
import { ResourceAddress } from "../../extension/domain/resource-address.js";
import { resourceTypes, validateAnchor } from "../../extension/domain/resource-types.js";
import { Action, addressKey, Catalog } from "../catalog.jsx";

const anchors = {
  "image-point": ["像素点", [["x", "X"], ["y", "Y"]]],
  "image-rect": ["矩形选区", [["x", "X"], ["y", "Y"], ["width", "宽"], ["height", "高"]]],
  "file-lines": ["行范围", [["start", "起始行"], ["end", "结束行"]]],
};

function AnchorForm({ entry, onBack, onSelect, onError }) {
  const [type, setType] = useState("");
  function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    let anchor;
    try {
      if (type) anchor = validateAnchor({ type,
        ...Object.fromEntries(anchors[type][1].map(([key]) => [key, Number(data.get(key))])) });
    } catch (error) { onError(error.message); return; }
    onSelect(entry, anchor);
  }
  return <form onSubmit={submit}>
    <p>{entry.title}</p>
    <div className="library-fields">
      <label>定位类型<select value={type} onChange={(event) => setType(event.target.value)}>
        <option value="">整个素材</option>
        {resourceTypes[entry.kind].anchors.map((key) => <option key={key} value={key}>{anchors[key][0]}</option>)}
      </select></label>
      {anchors[type]?.[1].map(([key, label]) => <label key={`${type}:${key}`}>{label}
        <input name={key} type="number" required />
      </label>)}
    </div>
    <div className="actions">
      <button type="submit" className="catalog-button catalog-primary">添加目标</button>
      <Action onClick={onBack}>返回选择</Action>
    </div>
  </form>;
}

export function MaterialPicker({ mode, connection, address, onSelect, onError, onClose }) {
  const [target, setTarget] = useState(null);
  const source = address && ResourceAddress.from(address);
  const accepts = (entry) => mode !== "move" || (source.parent?.key !== addressKey(entry.address) &&
    !source.contains(ResourceAddress.from(entry.address)));

  return <section className="material-picker" aria-label="选择素材">
    <div className="actions"><Action onClick={onClose}>关闭选择器</Action></div>
    <div hidden={Boolean(target)}><Catalog connection={connection} autoFocus accepts={accepts} onSelect={(entry) => {
      if (mode === "annotates" && resourceTypes[entry.kind].anchors.length) setTarget(entry);
      else onSelect(entry);
    }} /></div>
    {target && <AnchorForm entry={target} onBack={() => setTarget(null)} onSelect={onSelect} onError={onError} />}
  </section>;
}
