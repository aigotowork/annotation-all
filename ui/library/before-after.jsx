import { useState } from "react";
import { Action } from "../catalog.jsx";

const COMPARE_MODES = [
  ["grid", "验证图"],
  ["slider", "滑块对比"],
  ["split", "并排对比"],
];

export function BeforeAfterCompare({ beforeImages = [], artifacts = [] }) {
  const [mode, setMode] = useState(beforeImages.length ? "slider" : "grid");
  const [position, setPosition] = useState(50);
  const [beforeIndex, setBeforeIndex] = useState(0);
  const [afterIndex, setAfterIndex] = useState(0);

  if (!artifacts.length) return null;
  const canCompare = beforeImages.length > 0;
  const activeMode = canCompare ? mode : "grid";
  const before = beforeImages[Math.min(beforeIndex, Math.max(0, beforeImages.length - 1))];
  const after = artifacts[Math.min(afterIndex, artifacts.length - 1)];

  return (
    <div className="dispatch-artifacts" aria-label="Agent 验证截图">
      <div className="dispatch-line">
        <strong>Agent 验证截图（{artifacts.length}）</strong>
        {canCompare && (
          <div className="compare-mode-group" role="group" aria-label="对比视图">
            {COMPARE_MODES.map(([id, label]) => (
              <Action
                key={id}
                className={`catalog-button ${activeMode === id ? "catalog-primary" : ""}`}
                aria-pressed={activeMode === id}
                onClick={() => setMode(id)}
              >
                {label}
              </Action>
            ))}
          </div>
        )}
      </div>

      {activeMode !== "grid" && canCompare && (
        <div className="compare-controls">
          {beforeImages.length > 1 && (
            <label>
              Before
              <select value={beforeIndex} onChange={(e) => setBeforeIndex(Number(e.target.value))}>
                {beforeImages.map((img, i) => (
                  <option key={img.url} value={i}>{img.label}</option>
                ))}
              </select>
            </label>
          )}
          {artifacts.length > 1 && (
            <label>
              After
              <select value={afterIndex} onChange={(e) => setAfterIndex(Number(e.target.value))}>
                {artifacts.map((item, i) => (
                  <option key={`${item.round}:${item.hash}`} value={i}>
                    第 {item.round} 轮 · {item.caption || item.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      {activeMode === "slider" && canCompare && (
        <div className="compare-slider-stage" aria-label="Before/After 滑块对比">
          <div className="compare-frame">
            <img className="compare-img compare-img-after" src={after.url} alt={`After: ${after.caption || after.name}`} />
            <div className="compare-overlay" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
              <img className="compare-img compare-img-before" src={before.url} alt={`Before: ${before.label}`} />
            </div>
            <div className="compare-divider" style={{ left: `${position}%` }} aria-hidden="true" />
            <span className="compare-badge compare-badge-before">Before</span>
            <span className="compare-badge compare-badge-after">After · 第 {after.round} 轮</span>
          </div>
          <label className="compare-range-row">
            <span>拖动对比（{position}%）</span>
            <input
              type="range"
              min={0}
              max={100}
              value={position}
              aria-label="Before 与 After 对比滑块"
              onChange={(e) => setPosition(Number(e.target.value))}
            />
          </label>
        </div>
      )}

      {activeMode === "split" && canCompare && (
        <div className="compare-split-grid" aria-label="Before/After 并排对比">
          <figure className="dispatch-artifact-card">
            <a href={before.url} target="_blank" rel="noreferrer">
              <img src={before.url} alt={`Before: ${before.label}`} />
            </a>
            <figcaption><span>Before · {before.label}</span></figcaption>
          </figure>
          <figure className="dispatch-artifact-card">
            <a href={after.url} target="_blank" rel="noreferrer">
              <img src={after.url} alt={`After: ${after.caption || after.name}`} />
            </a>
            <figcaption>
              <span>After · 第 {after.round} 轮 · {after.caption || after.name}</span>
              {after.feedbackId && <code>#{after.feedbackId}</code>}
            </figcaption>
          </figure>
        </div>
      )}

      {activeMode === "grid" && (
        <div className="dispatch-artifact-grid">
          {artifacts.map((item) => (
            <figure key={`${item.round}:${item.hash}`} className="dispatch-artifact-card">
              <a href={item.url} target="_blank" rel="noreferrer" title={`查看原图：${item.name}`}>
                <img src={item.url} alt={item.caption || item.name} loading="lazy" />
              </a>
              <figcaption>
                <span>第 {item.round} 轮 · {item.caption || item.name}</span>
                {item.feedbackId && <code>#{item.feedbackId}</code>}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
