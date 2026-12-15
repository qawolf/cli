import { sleep as defaultSleep } from "~/core/sleep.js";

/**
 * Everything about the machine these handlers touch, in one injectable bundle
 * so that a test drives them with the environment it chose, and a clock and a
 * sleep it controls.
 */
export type AgentDeps = {
  env: Record<string, string | undefined>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

export function makeAgentDeps(options: {
  env: Record<string, string | undefined>;
}): AgentDeps {
  return {
    env: options.env,
    now: Date.now,
    sleep: defaultSleep,
  };
}
