import { join } from "node:path";

import { reviewPrepareMessages } from "~/core/messages/reviewPrepare.js";
import { agentFacts, isReviewAgent } from "~/core/review/setup/agents.js";
import type { CommandContext, CommandResult } from "~/shell/commandContext.js";
import { createGitHubClient } from "~/shell/github/createGitHubClient.js";
import type { GitHubClient } from "~/shell/github/types.js";
import { defaultSpawn, type SpawnFn } from "~/shell/spawn.js";

import { type AgentTask, agentTaskOf, readTask } from "./agentTask.js";
import { chooseAgent } from "./chooseAgent.js";
import { PrepareFailure } from "./failure.js";
import { prepareAnswer } from "./prepareAnswer.js";
import { prepareLessons } from "./prepareLessons.js";
import { prepareReview } from "./prepareReview.js";
import { type Env, readRunnerEnv, type RunnerEnv } from "./runnerEnv.js";
import type { Prepared, PrepareInput } from "./types.js";
import { writeRunnerValues } from "./writeRunnerValues.js";

export type PrepareOptions = { codingAgent: string; model?: string };

export type PrepareDeps = {
  connectGitHub: (options: { apiUrl: string; token: string }) => GitHubClient;
  /** The checkout of the default branch. */
  cwd: string;
  env: Env;
  platform: NodeJS.Platform;
  spawn: SpawnFn;
};

export function makeDefaultPrepareDeps(): PrepareDeps {
  return {
    connectGitHub: (options) => createGitHubClient({ ...options, fetch }),
    cwd: process.cwd(),
    env: process.env,
    platform: process.platform,
    spawn: defaultSpawn,
  };
}

function prepareTask(input: PrepareInput, task: AgentTask): Promise<Prepared> {
  switch (task.type) {
    case "learn":
      return prepareLessons(input);
    case "review":
      return prepareReview(input, { isBaseChanged: task.isBaseChanged });
    case "fix-all":
    case "reply":
      return prepareAnswer(input, task);
  }
}

async function runTask(
  { fs }: CommandContext,
  { connectGitHub, cwd, env, platform, spawn }: PrepareDeps,
  runner: RunnerEnv,
  task: AgentTask,
): Promise<Prepared> {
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
  const prepared = await prepareTask(input, task);
  if (prepared.type === "nothing") return prepared;
  const promptFile = join(folder, "prompt.md");
  await fs.writeFile(promptFile, prepared.prompt);
  await writeRunnerValues({
    fs,
    path: runner.GITHUB_ENV,
    values: {
      QAWOLF_PROMPT_FILE: promptFile,
      QAWOLF_RESULT_FILE: prepared.resultFile,
    },
  });
  return prepared;
}

function fallbackOf(agent: string, model: string | undefined) {
  if (!isReviewAgent(agent))
    throw new PrepareFailure(
      reviewPrepareMessages.agentSettings.unknownAgent(agent),
    );
  return { agent, model: model ?? agentFacts[agent].defaultModel };
}

/** `qawolf review prepare`: the step before the team's agent, in the job that can't write to GitHub. */
export async function handleReviewPrepare(
  ctx: CommandContext,
  { codingAgent, model }: PrepareOptions,
  deps: PrepareDeps,
): Promise<CommandResult> {
  try {
    const runner = readRunnerEnv(deps.env);
    const settings = await chooseAgent({
      checkout: deps.cwd,
      fallback: fallbackOf(codingAgent, model),
      fs: ctx.fs,
    });
    const task = agentTaskOf(await readTask(ctx.fs, runner));
    const prepared =
      task.type === "nothing" ? task : await runTask(ctx, deps, runner, task);
    const isReady = prepared.type === "ready";
    await writeRunnerValues({
      fs: ctx.fs,
      path: runner.GITHUB_OUTPUT,
      values: isReady
        ? {
            ...settings,
            "head-sha": prepared.headSha,
            "merge-base": prepared.mergeBase ?? "",
            run: "true",
            task: task.type,
          }
        : { run: "false" },
    });
    if (isReady)
      ctx.ui.info(
        reviewPrepareMessages.reviewsWith(
          agentFacts[settings.agent].label,
          settings.model,
          settings.reasoning,
        ),
      );
    ctx.ui.info(
      isReady
        ? reviewPrepareMessages.ready(prepared.what, prepared.headSha)
        : reviewPrepareMessages.nothingToDo(prepared.reason),
    );
  } catch (error) {
    if (error instanceof PrepareFailure) return { error: error.message };
    throw error;
  }
}
