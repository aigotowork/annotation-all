/** @aiPurpose Keep story interactions manual by default while retaining scripted and CLI checks. */
import type { StoryContext } from "@storybook/react-vite";
import type { Args } from "storybook/internal/types";

/**
 * @aiPurpose Gate an existing play function without changing its context or interaction steps.
 * @aiUsage Wrap a story's play callback; select Scripted and remount to run it in the workbench.
 * @aiBehavior Vitest test mode always executes the callback, regardless of toolbar globals.
 */
export function manualPlay<TArgs extends Args = Args>(
  play: (context: StoryContext<TArgs>) => Promise<void>,
): (context: StoryContext<TArgs>) => Promise<void> {
  return async context => {
    if (import.meta.env.MODE === "test" || context.globals.interactionPlayback === "scripted") {
      await play(context);
    }
  };
}
