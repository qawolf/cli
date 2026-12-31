import { join } from "node:path";

import { promptProfileOf } from "~/core/review/prompt/profile.js";
import type { ReviewAgent } from "~/core/review/setup/agents.js";
import { skippedResult } from "~/core/review/skipRules.js";
import type { Fs } from "~/shell/fs.js";
import type { GitHubClient } from "~/shell/github/types.js";
import type { SpawnFn } from "~/shell/spawn.js";

import type { AgentTask } from "./agentTask.js";
import { prepareAnswer } from "./prepareAnswer.js";
import { prepareLessons } from "./prepareLessons.js";
import { prepareReview } from "./prepareReview.js";
import type { Env, RunnerEnv } from "./runnerEnv.js";
import type { Prepared, PrepareInput } from "./types.js";
import { writeRunnerValues } from "./writeRunnerValues.js";

export type PrepareDeps = {
  connectGitHub: (options: { apiUrl: string; token: string }) => GitHubClient;
  /** The checkout of the default branch. */
  cwd: string;
  env: Env;
  platform: NodeJS.Platform;
  spawn: SpawnFn;
};

function prepareTask({
  agent,
  input,
  model,
  skill,
  task,
}: {
  agent: ReviewAgent;
  input: PrepareInput;
  model: string;
  skill: string;
  task: AgentTask;
}): Promise<Prepared> {
  switch (task.type) {
    case "learn":
      return prepareLessons(input);
    case "review":
      return prepareReview(input, {
        isBaseChanged: task.isBaseChanged,
        isWholeReviewAskedFor: task.isWholeReviewAskedFor,
        profile: promptProfileOf({ agent, model }),
        skill,
      });
    case "fix-all":
    case "reply":
      return prepareAnswer(input, task);
  }
}

export async function runTask({
  agent,
  deps: { connectGitHub, cwd, env, platform, spawn },
  fs,
  model,
  runner,
  skill,
  task,
}: {
  agent: ReviewAgent;
  deps: PrepareDeps;
  fs: Fs;
  model: string;
  runner: RunnerEnv;
  skill: string;
  task: AgentTask;
}): Promise<Prepared> {
  const folder = join(runner.RUNNER_TEMP, "qawolf-code-review");
  // An old result left here would be posted as this run's.
  await fs.rm(folder, { force: true, recursive: true });
  await fs.mkdir(folder, { recursive: true });
  const github = connectGitHub({
    apiUrl: runner.GITHUB_API_URL,
    token: runner.GH_TOKEN,
  });
  const input = {
    folder,
    fs,
    git: { cwd, env, platform, spawn },
    ref: {
      github,
      number: task.pullRequest,
      repository: runner.GITHUB_REPOSITORY,
    },
    runner,
  };
  const prepared = await prepareTask({ agent, input, model, skill, task });
  if (prepared.type === "nothing") return prepared;
  if (prepared.type === "kept")
    await fs.writeFile(
      prepared.resultFile,
      prepared.result === undefined
        ? skippedResult
        : JSON.stringify(prepared.result),
    );
  const isKept = prepared.type === "kept";
  const agentFile = isKept
    ? join(folder, "not-used.json")
    : prepared.resultFile;
  const promptFile = join(folder, "prompt.md");
  await fs.writeFile(promptFile, prepared.prompt);
  await writeRunnerValues({
    fs,
    path: runner.GITHUB_ENV,
    values: {
      QAWOLF_PROMPT_FILE: promptFile,
      QAWOLF_RESULT_FILE: agentFile,
    },
  });
  return prepared;
}
