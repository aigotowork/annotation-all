import type { MouseEvent, ReactNode } from "react";

export type ThemeMode = "dark" | "light";
export type ActionTone = "primary" | "secondary" | "danger";
export type ActionPriority = "primary" | "inline" | "overflow" | "danger";
export type ActionDensity = "default" | "compact";
export type StatusTone = "neutral" | "info" | "warning" | "danger" | "success";

export interface ActionDescriptor {
  id: string;
  label: string;
  icon?: ReactNode;
  monogram?: string;
  tone?: ActionTone;
  priority: ActionPriority;
  disabled?: boolean;
  loading?: boolean;
  active?: boolean;
  ariaLabel?: string;
  tooltip?: string;
  requireTrusted?: boolean;
  onSelect: (event: MouseEvent<HTMLButtonElement>) => void;
}

export interface ActionBarPolicyOptions {
  density: ActionDensity;
  maxInline?: number;
}

export interface PartitionedActions {
  primary: ActionDescriptor | null;
  inline: ActionDescriptor[];
  overflow: ActionDescriptor[];
  danger: ActionDescriptor[];
}

export class ActionBarPolicy {
  private readonly actions: readonly ActionDescriptor[];
  private readonly density: ActionDensity;
  private readonly maxInline: number;

  constructor(actions: readonly ActionDescriptor[], options: ActionBarPolicyOptions) {
    this.actions = actions;
    this.density = options.density;
    const defaultMaxInline = options.density === "compact" ? 1 : 3;
    this.maxInline = Math.max(0, options.maxInline ?? defaultMaxInline);
  }

  partition(): PartitionedActions {
    let primary: ActionDescriptor | null = null;
    const inline: ActionDescriptor[] = [];
    const overflow: ActionDescriptor[] = [];
    const danger: ActionDescriptor[] = [];

    for (const action of this.actions) {
      if (action.priority === "primary") {
        if (!primary) {
          primary = action;
        } else {
          overflow.push(action);
        }
        continue;
      }

      if (action.priority === "danger") {
        danger.push(action);
        continue;
      }

      if (action.priority === "inline") {
        if (inline.length < this.maxInline) {
          inline.push(action);
        } else {
          overflow.push(action);
        }
        continue;
      }

      overflow.push(action);
    }

    return { primary, inline, overflow, danger };
  }

  getDensity(): ActionDensity {
    return this.density;
  }
}

export function resolveThemeMode(theme?: ThemeMode, lightMode?: boolean): ThemeMode | undefined {
  if (theme) return theme;
  if (lightMode === true) return "light";
  if (lightMode === false) return "dark";
  return undefined;
}

export function invokeAction(
  action: Pick<ActionDescriptor, "disabled" | "loading" | "requireTrusted" | "onSelect">,
  event: MouseEvent<HTMLButtonElement>,
): void {
  if (action.disabled || action.loading) return;
  if (action.requireTrusted && !event.nativeEvent.isTrusted) return;
  action.onSelect(event);
}
