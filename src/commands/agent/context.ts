import { makeAgentDeps } from "~/domains/agent/deps.js";
import { sessionIdEnvironmentVariable } from "~/domains/agent/resolveSessionId.js";

export const sessionFlagDescription = `Session to target. Defaults to ${sessionIdEnvironmentVariable}`;

export const timeoutFlagDescription =
  "Give up following after this long. A session that never settles would otherwise hold a CI job open until the build is killed";

/** Binds the handlers' machine dependencies to the real process. */
export function agentDeps(): ReturnType<typeof makeAgentDeps> {
  return makeAgentDeps({
    env: process.env,
  });
}
