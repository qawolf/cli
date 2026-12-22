import type { SpawnFn, SpawnResult } from "~/shell/spawn.js";

export type ToolDeps = {
  platform: NodeJS.Platform;
  spawn: SpawnFn;
};

export type Tool = (args: string[], stdin?: string) => Promise<SpawnResult>;

/** A refusal or a failed step, in words for the person who ran the command. */
export class InitFailure extends Error {}

/** A remote URL can carry a token, and git repeats it in what it says. */
export function withoutCredentials(text: string): string {
  return text.replace(/\/\/[^/@\s]+@/g, "//").trim();
}

export function makeTool(
  { platform, spawn }: ToolDeps,
  command: string,
  firstArgs: string[] = [],
): Tool {
  return (args, stdin) =>
    spawn(command, [...firstArgs, ...args], {
      // Never wait for a password nobody will type.
      env: { GH_PROMPT_DISABLED: "1", GIT_TERMINAL_PROMPT: "0" },
      platform,
      // An empty input closes the pipe, so nothing waits to read from it.
      stdin: stdin ?? "",
    });
}

export const gitIn = (deps: ToolDeps, directory: string): Tool =>
  makeTool(deps, "git", ["-C", directory]);
