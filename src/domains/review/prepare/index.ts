import { reviewPrepareMessages } from "~/core/messages/reviewPrepare.js";
import type { AgentSettings } from "~/core/review/agentSettings.js";
import { agentFacts, isReviewAgent } from "~/core/review/setup/agents.js";
import type { CommandContext, CommandResult } from "~/shell/commandContext.js";
import { createGitHubClient } from "~/shell/github/createGitHubClient.js";
import { defaultSpawn } from "~/shell/spawn.js";

import { agentTaskOf, readTask } from "./agentTask.js";
import { chooseAgent, readSkill } from "./chooseAgent.js";
import { PrepareFailure } from "./failure.js";
import { readRunnerEnv } from "./runnerEnv.js";
import { type PrepareDeps, runTask } from "./runTask.js";
import type { Prepared } from "./types.js";
import { writeRunnerValues } from "./writeRunnerValues.js";

export type { PrepareDeps } from "./runTask.js";
export type PrepareOptions = { codingAgent: string; model?: string };

export function makeDefaultPrepareDeps(): PrepareDeps {
  return {
    connectGitHub: (options) => createGitHubClient({ ...options, fetch }),
    cwd: process.cwd(),
    env: process.env,
    platform: process.platform,
    spawn: defaultSpawn,
  };
}

function fallbackOf(agent: string, model: string | undefined) {
  if (!isReviewAgent(agent))
    throw new PrepareFailure(
      reviewPrepareMessages.agentSettings.unknownAgent(agent),
    );
  return { agent, model: model ?? agentFacts[agent].defaultModel };
}

function describePrepared(
  prepared: Prepared,
  { agent, model, reasoning }: AgentSettings,
): string[] {
  switch (prepared.type) {
    case "nothing":
      return [reviewPrepareMessages.nothingToDo(prepared.reason)];
    case "kept":
      return [
        prepared.result === undefined
          ? reviewPrepareMessages.skipped
          : reviewPrepareMessages.kept(prepared.headSha),
      ];
    case "ready":
      return [
        reviewPrepareMessages.reviewsWith(
          agentFacts[agent].label,
          model,
          reasoning,
        ),
        reviewPrepareMessages.ready(prepared.what, prepared.headSha),
      ];
  }
}

/** `qawolf review prepare`: the step before the team's agent, in the job that can't write to GitHub. */
export async function handleReviewPrepare(
  ctx: CommandContext,
  options: PrepareOptions,
  deps: PrepareDeps,
): Promise<CommandResult> {
  try {
    const runner = readRunnerEnv(deps.env);
    const skill = await readSkill(ctx.fs, deps.cwd);
    const settings = chooseAgent({
      fallback: fallbackOf(options.codingAgent, options.model),
      skill,
    });
    const { agent, model, reasoning } = settings;
    const task = agentTaskOf(await readTask(ctx.fs, runner));
    const prepared =
      task.type === "nothing"
        ? task
        : await runTask({
            agent,
            deps,
            fs: ctx.fs,
            model,
            runner,
            skill,
            task,
          });
    await writeRunnerValues({
      fs: ctx.fs,
      path: runner.GITHUB_OUTPUT,
      values:
        prepared.type === "nothing"
          ? { run: "false" }
          : {
              ...(prepared.type === "ready" ? { agent } : {}),
              model,
              reasoning,
              "head-sha": prepared.headSha,
              "merge-base": prepared.mergeBase ?? "",
              run: "true",
              task: task.type,
            },
    });
    for (const line of describePrepared(prepared, settings)) ctx.ui.info(line);
  } catch (error) {
    if (error instanceof PrepareFailure) return { error: error.message };
    throw error;
  }
}
