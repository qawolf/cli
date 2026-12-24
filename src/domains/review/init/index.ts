import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import { isReasoningLevel } from "~/core/review/agentSettings.js";
import {
  isEnvironmentName,
  isModelName,
  isReviewAgent,
  reviewAgents,
} from "~/core/review/setup/agents.js";
import { renderPullRequestBody } from "~/core/review/setup/renderPullRequestBody.js";
import type { CommandContext, CommandResult } from "~/shell/commandContext.js";
import { exitCodes } from "~/shell/exit.js";
import { defaultSpawn } from "~/shell/spawn.js";

import packageJson from "../../../../package.json" with { type: "json" };
import { type Asked, buildPlan } from "./buildPlan.js";
import { readGitHubFacts } from "./github.js";
import { readDefaultBranch, readRepository } from "./readRepository.js";
import { report } from "./report.js";
import { setUpByPullRequest } from "./setUpByPullRequest.js";
import { checkoutSource } from "./sources.js";
import { InitFailure, type ToolDeps } from "./tools.js";

export type ReviewInitOptions = {
  agent?: string | undefined;
  environment?: string | undefined;
  model?: string | undefined;
  /** False with `--no-pr`. */
  pr: boolean;
  reasoning?: string | undefined;
};

export type ReviewInitDeps = ToolDeps & {
  cliVersion: string;
  cwd: string;
  tempDir: string;
};

export function makeDefaultReviewInitDeps(): ReviewInitDeps {
  return {
    cliVersion: packageJson.version,
    cwd: process.cwd(),
    platform: process.platform,
    spawn: defaultSpawn,
    tempDir: tmpdir(),
  };
}

function readAsked({
  agent,
  environment,
  model,
  reasoning,
}: ReviewInitOptions): Asked {
  if (agent !== undefined && !isReviewAgent(agent))
    throw new InitFailure(reviewInitMessages.badAgent(agent, reviewAgents));
  if (model !== undefined && !isModelName(model))
    throw new InitFailure(reviewInitMessages.badModel(model));
  if (environment !== undefined && !isEnvironmentName(environment))
    throw new InitFailure(reviewInitMessages.badEnvironment(environment));
  if (reasoning === "" || !isReasoningLevel(reasoning ?? ""))
    throw new InitFailure(reviewInitMessages.badReasoning(reasoning ?? ""));
  return { agent, environment, model, reasoning };
}

async function setUp(
  ctx: CommandContext,
  options: ReviewInitOptions,
  deps: ReviewInitDeps,
): Promise<void> {
  const asked = readAsked(options);
  const repository = await readRepository(deps, deps.cwd);
  const defaultBranch = await readDefaultBranch(deps, repository);
  const github = await readGitHubFacts(deps, {
    defaultBranch,
    name: repository.name,
  });
  const planOf = {
    asked,
    cliVersion: deps.cliVersion,
    defaultBranch,
    deps,
    github,
    repository: repository.name,
  };
  if (options.pr) {
    await setUpByPullRequest({ ctx, deps, planOf, repository });
    return;
  }

  const source = await checkoutSource(deps, repository, ctx.fs);
  const plan = await buildPlan({ ...planOf, source });
  for (const { content, path } of plan.writes) {
    const file = join(repository.root, path);
    await ctx.fs.mkdir(dirname(file), { recursive: true });
    await ctx.fs.writeFile(file, content);
  }
  const files = plan.writes.map(({ path }) => path);
  if (files.length === 0) {
    const message = reviewInitMessages.inPlace;
    report(ctx, plan, { message, status: "unchanged" }, { isMerged: true });
    return;
  }
  const title = `${plan.isUpdate ? "Update" : "Set up"} QA Wolf Code Review`;
  report(
    ctx,
    plan,
    {
      files,
      message: reviewInitMessages.wrote(files),
      pullRequest: { body: renderPullRequestBody(plan.facts), title },
      status: "written",
    },
    { isMerged: false },
  );
}

/** `qawolf review init`: asks nothing, and says what it chose and why. */
export async function handleReviewInit(
  ctx: CommandContext,
  options: ReviewInitOptions,
  deps: ReviewInitDeps,
): Promise<CommandResult> {
  try {
    await setUp(ctx, options, deps);
    return undefined;
  } catch (error) {
    if (!(error instanceof InitFailure)) throw error;
    return { error: error.message, exitCode: exitCodes.config };
  }
}
