/** @aiPurpose Render a native checkbox as a binary setting control. */
import { useState, type InputHTMLAttributes } from "react";
import { useEnsureStyles } from "../../styles/install";
import styles, { css } from "./styles.module.scss";

/** @aiPurpose Expose binary settings with native input semantics. @aiUsage Label the input and supply checked/onChange for controlled settings. */
export function Switch({ checked, defaultChecked, className, onChange, ...input }: InputHTMLAttributes<HTMLInputElement>) {
  const [local, update] = useState(Boolean(defaultChecked));
  const install = useEnsureStyles("switch", css);
  const enabled = checked ?? local;
  return <div ref={install} className={[styles.switchContainer, className].filter(Boolean).join(" ")} data-checked={enabled ? "" : undefined}>
    <input {...input} type="checkbox" checked={enabled} className={styles.switchInput} onChange={event => { update(event.target.checked); onChange?.(event); }} />
    <span className={styles.switchThumb} aria-hidden="true" />
  </div>;
}
