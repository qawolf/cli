import { reviewPrepareMessages } from "~/core/messages/reviewPrepare.js";

import { PrepareFailure } from "./failure.js";

export type Env = Record<string, string | undefined>;

const runnerNames = [
  "GH_TOKEN",
  "GITHUB_API_URL",
  "GITHUB_ENV",
  "GITHUB_EVENT_NAME",
  "GITHUB_EVENT_PATH",
  "GITHUB_OUTPUT",
  "GITHUB_REPOSITORY",
  "GITHUB_RUN_ATTEMPT",
  "GITHUB_SERVER_URL",
  "RUNNER_TEMP",
] as const;

export type RunnerEnv = Record<(typeof runnerNames)[number], string>;

function isComplete(env: Env): env is RunnerEnv {
  return runnerNames.every((name) => env[name]);
}

export function readRunnerEnv(env: Env): RunnerEnv {
  if (isComplete(env)) return env;
  throw new PrepareFailure(
    reviewPrepareMessages.missingEnv(runnerNames.filter((name) => !env[name])),
  );
}
