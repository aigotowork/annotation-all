import { Tooltip, type TooltipSide } from "../tooltip";
import { IconHelp } from "../../icons";
import styles, { css } from "./styles.module.scss";
import { useEnsureStyles } from "../../styles/install";

export interface HelpTooltipProps {
  content: string;
  side?: TooltipSide;
  ariaLabel?: string;
}

export const HelpTooltip = ({
  content,
  side = "top",
  ariaLabel,
}: HelpTooltipProps) => {
  const styleRef = useEnsureStyles("ba-help-tooltip", css);
  return (
    <Tooltip className={styles.tooltip} content={content} side={side}>
      <span
        ref={styleRef}
        className={styles.trigger}
        tabIndex={0}
        role="img"
        aria-label={ariaLabel ?? content}
      >
        <IconHelp className={styles.tooltipIcon} size={16} />
      </span>
    </Tooltip>
  );
};
