import { reviewPrepareMessages } from "~/core/messages/reviewPrepare.js";
import type { SpawnFn } from "~/shell/spawn.js";

import { PrepareFailure } from "./failure.js";
import type { Env } from "./runnerEnv.js";

export type GitDeps = {
  cwd: string;
  env: Env;
  platform: NodeJS.Platform;
  spawn: SpawnFn;
};

/** `what` finishes the sentence "Couldn't …". */
export type Git = (what: string, args: string[]) => Promise<string>;

/**
 * Git for a checkout that takes in code nobody has reviewed. It runs no hooks
 * and writes a symbolic link as a small text file, so no link in the pull
 * request can point the agent at a file outside the folder.
 */
const safeConfig = [
  "core.hooksPath=/dev/null",
  "core.symlinks=false",
  "core.fsmonitor=false",
  "submodule.recurse=false",
];

/**
 * The token goes in through the environment, so it is never on disk or in the
 * list of processes. It is sent only to GitHub's own address. The empty value
 * first drops a header that the checkout step may have saved: GitHub refuses a
 * request with two.
 */
function tokenEnv(env: Env, auth: { serverUrl: string; token: string }): Env {
  const first = Number(env["GIT_CONFIG_COUNT"] ?? 0);
  const key = `http.${auth.serverUrl}/.extraheader`;
  const basic = Buffer.from(`x-access-token:${auth.token}`).toString("base64");
  return {
    GIT_CONFIG_COUNT: String(first + 2),
    [`GIT_CONFIG_KEY_${String(first)}`]: key,
    [`GIT_CONFIG_VALUE_${String(first)}`]: "",
    [`GIT_CONFIG_KEY_${String(first + 1)}`]: key,
    [`GIT_CONFIG_VALUE_${String(first + 1)}`]: `AUTHORIZATION: basic ${basic}`,
  };
}

export function makeGit({
  auth,
  config = [],
  cwd,
  env,
  platform,
  spawn,
  successCodes = [0],
}: GitDeps & {
  auth?: { serverUrl: string; token: string };
  config?: readonly string[];
  successCodes?: readonly number[];
}): Git {
  const gitEnv = {
    GIT_LFS_SKIP_SMUDGE: "1",
    GIT_TERMINAL_PROMPT: "0",
    ...(auth === undefined ? {} : tokenEnv(env, auth)),
  };
  const flags = [...safeConfig, ...config].flatMap((entry) => ["-c", entry]);
  return async (what, args) => {
    const result = await spawn("git", ["-C", cwd, ...flags, ...args], {
      env: gitEnv,
      platform,
    });
    if (successCodes.includes(result.exitCode)) return result.stdout;
    // One line, so nothing git repeats from the remote starts a line of the log.
    const detail = result.stderr.trim().replace(/\s+/g, " ");
    throw new PrepareFailure(reviewPrepareMessages.gitFailed(what, detail));
  };
}
