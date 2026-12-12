import { useId } from "react";
import { Checkbox, HelpTooltip } from "../../../design-system";
import styles from "./checkbox-field.module.scss";

/** Labeled checkbox field for toolbar settings. */
export function CheckboxField({ label, tooltip, checked, onChange }: {
  label: string;
  tooltip?: string;
  checked: boolean;
  onChange: React.ChangeEventHandler<HTMLInputElement>;
}) {
  const id = useId();
  return <div className={styles.container}>
    <Checkbox id={id} checked={checked} onChange={onChange} />
    <label className={styles.label} htmlFor={id}>{label}</label>
    {tooltip && <HelpTooltip content={tooltip} />}
  </div>;
}
