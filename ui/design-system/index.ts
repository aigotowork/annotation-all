/** @aiPurpose Shared design system contracts, primitives, motion hooks and shadow-root styles. */
import { css as tokensCss } from "./tokens.scss";
import { css as resetCss } from "./styles/shadow-baseline.scss";
import { css as iconsCss } from "./icons/icons.module.scss";
import { css as switchCss } from "./primitives/switch/styles.module.scss";
import { css as checkboxCss } from "./primitives/checkbox/styles.module.scss";
import { css as helpTooltipCss } from "./primitives/help-tooltip/styles.module.scss";
import { css as iconButtonCss } from "./primitives/icon-button/styles.module.scss";
import { css as actionBarCss } from "./primitives/action-bar/styles.module.scss";
import { css as dialogShellCss } from "./primitives/dialog-shell/styles.module.scss";
import { css as statusCss } from "./primitives/status/styles.module.scss";
import { css as annotationPopupCss } from "./primitives/annotation-popup/styles.module.scss";

/**
 * @aiPurpose Complete shared stylesheet for an annotation shadow root.
 * @aiUsage Install once in the same root as the exported primitives.
 */
const stylesheets = {
  "ba-tokens": tokensCss,
  "ba-reset": resetCss,
  icons: iconsCss,
  switch: switchCss,
  checkbox: checkboxCss,
  "ba-help-tooltip": helpTooltipCss,
  "ba-icon-button": iconButtonCss,
  "ba-action-bar": actionBarCss,
  "ba-dialog-shell": dialogShellCss,
  "ba-status": statusCss,
  "annotation-popup": annotationPopupCss,
};
export const designSystemStyleIds = Object.keys(stylesheets).join(" ");
export const designSystemCss = Object.values(stylesheets).join("\n");

export {
  ActionBarPolicy,
  invokeAction,
  resolveThemeMode,
  type ActionBarPolicyOptions,
  type ActionDensity,
  type ActionDescriptor,
  type ActionPriority,
  type ActionTone,
  type PartitionedActions,
  type StatusTone,
  type ThemeMode,
} from "./contracts";

export {
  IconButton,
  MonogramBadge,
  type IconButtonProps,
  type MonogramBadgeProps,
} from "./primitives/icon-button";
export {
  AdaptiveActionBar,
  type AdaptiveActionBarProps,
} from "./primitives/action-bar";
export {
  DialogShell,
  FloatingCard,
  type DialogShellProps,
  type FloatingCardProps,
} from "./primitives/dialog-shell";
export {
  EmptyState,
  InlineBanner,
  type EmptyStateProps,
  type InlineBannerProps,
} from "./primitives/status";
export {
  AnnotationPopup,
  AnnotationPopupCSS,
  type AnnotationPopupCSSHandle,
  type AnnotationPopupCSSProps,
} from "./primitives/annotation-popup";
export {
  AnnotationEditor,
  type AnnotationEditorHandle,
  type AnnotationEditorProps,
} from "./primitives/annotation-popup/annotation-editor";
export { Switch } from "./primitives/switch";
export { Checkbox } from "./primitives/checkbox";
export { Tooltip, type TooltipProps, type TooltipSide } from "./primitives/tooltip";
export { HelpTooltip, type HelpTooltipProps } from "./primitives/help-tooltip";
export * from "./icons";
export { usePanelPresence } from "./motion/presence";
export { useExitCompletion } from "./motion/presence";
export { useLatestAction } from "./operations/latest-action";
export { ensureStyles, useEnsureStyles } from "./styles/install";
