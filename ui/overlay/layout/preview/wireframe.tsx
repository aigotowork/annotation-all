/** @aiPurpose Render scalable wireframe scenes for both placed components and catalog thumbnails. */
import { WireframeScene } from "./wireframe-model";
import styles from "./wireframe.module.scss";

type WireframeProps = { type: string; width: number; height: number; text?: string };

/** @aiPurpose Preview a component without rendering interactive host content. @aiUsage Supply the component kind and its intended dimensions. */
export function Wireframe({ type, width, height, text }: WireframeProps) {
  if (type === "element") return null;
  const scene = new WireframeScene(type, width, height, text);
  return <svg className={styles.preview} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" data-wireframe-kind={type}>
    {scene.parts.map((part, index) => {
      const className = part.emphasis ? styles.accent : styles.part;
      const common = { key: index, className, vectorEffect: "non-scaling-stroke" as const };
      switch (part.shape) {
        case "line": return <line {...common} x1={part.x} y1={part.y} x2={part.x + part.width} y2={part.y} />;
        case "circle": return <ellipse {...common} cx={part.x + part.width / 2} cy={part.y + part.height / 2} rx={part.width / 2} ry={part.height / 2} />;
        case "text": return <text key={index} className={styles.caption} x={part.x} y={part.y} textLength={Math.min(part.width, (part.label?.length ?? 0) * 4)} lengthAdjust="spacingAndGlyphs">{part.label?.slice(0, 80)}</text>;
        case "path": return <path {...common} d={part.path} />;
        default: return <rect {...common} x={part.x} y={part.y} width={part.width} height={part.height} rx="2" />;
      }
    })}
  </svg>;
}
