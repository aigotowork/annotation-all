/** @aiPurpose Present a native checkbox with controlled or local checked state. */
import { useState, type InputHTMLAttributes } from "react";
import { IconCheck } from "../../icons";
import styles, { css } from "./styles.module.scss";
import { useEnsureStyles } from "../../styles/install";

/** @aiPurpose Keep native keyboard and form behavior behind the checkbox treatment. @aiUsage Provide an accessible label and optionally control checked/onChange. */
export function Checkbox({ className, checked, defaultChecked, onChange, ...input }: InputHTMLAttributes<HTMLInputElement>) {
  const [local, update] = useState(Boolean(defaultChecked));
  const install = useEnsureStyles("checkbox", css);
  return <div ref={install} className={[styles.checkboxContainer, className].filter(Boolean).join(" ")} data-checked={(checked ?? local) ? "" : undefined}>
    <input {...input} type="checkbox" className={styles.checkboxInput} checked={checked ?? local} onChange={event => { update(event.target.checked); onChange?.(event); }} />
    <span className={styles.checkboxCheck} aria-hidden="true"><IconCheck size={14} /></span>
  </div>;
}
