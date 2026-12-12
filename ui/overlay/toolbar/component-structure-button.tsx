import { IconListSparkle } from "../../design-system";
import styles from "./styles.module.scss";

export function ComponentStructureButton({ active, disabled, tabIndex, onClick }: {
  active: boolean;
  disabled?: boolean;
  tabIndex?: number;
  onClick: React.MouseEventHandler<HTMLButtonElement>;
}) {
  const label = "组件结构";
  const tooltip = disabled ? `${label}（已暂停）` : label;

  return (
    <div className={styles.buttonWrapper}>
      <button
        type="button"
        className={styles.controlButton}
        onClick={onClick}
        data-active={active || undefined}
        aria-label={label}
        aria-pressed={active}
        tabIndex={tabIndex}
        disabled={disabled}
        data-ba-control="structure"
      >
        <IconListSparkle size={20} />
      </button>
      <span className={styles.buttonTooltip} role="tooltip">
        {tooltip}
      </span>
    </div>
  );
}
