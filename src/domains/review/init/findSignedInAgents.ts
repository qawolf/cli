import type { ReviewAgent } from "~/core/review/setup/agents.js";

import { makeTool, type ToolDeps } from "./tools.js";

const statusCommands: [ReviewAgent, string, string[]][] = [
  ["codex", "codex", ["login", "status"]],
  ["claude", "claude", ["auth", "status"]],
  ["cursor", "cursor-agent", ["status"]],
];

const patienceMs = 5000;

/** Which agent CLIs on this machine say someone is signed in. */
export async function findSignedInAgents(
  deps: ToolDeps,
): Promise<ReviewAgent[]> {
  const found = await Promise.all(
    statusCommands.map(async ([agent, command, args]) => {
      // npm installs these as .cmd files on Windows.
      const name = deps.platform === "win32" ? `${command}.cmd` : command;
      // Unref'd, so it never keeps the command waiting once the CLI has answered.
      const answer = await Promise.race([
        makeTool(deps, name)(args),
        new Promise<undefined>((resolve) => {
          setTimeout(resolve, patienceMs).unref();
        }),
      ]);
      const isSignedIn =
        answer?.exitCode === 0 && !/not logged in/i.test(answer.stdout);
      return isSignedIn ? [agent] : [];
    }),
  );
  return found.flat();
}
