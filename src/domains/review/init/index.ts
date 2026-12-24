import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import { renderPullRequestBody } from "~/core/review/setup/renderPullRequestBody.js";
import type { CommandContext, CommandResult } from "~/shell/commandContext.js";
import { exitCodes } from "~/shell/exit.js";
import {
  defaultSpawn,
  type SpawnAttachedFn,
  spawnAttached,
} from "~/shell/spawn.js";

import packageJson from "../../../../package.json" with { type: "json" };
import { buildPlan } from "./buildPlan.js";
import { finishSetup } from "./finishSetup.js";
import { readGitHubFacts } from "./github.js";
import { readAsked } from "./readAsked.js";
import { readDefaultBranch, readRepository } from "./readRepository.js";
import { report } from "./report.js";
import { setUpByPullRequest } from "./setUpByPullRequest.js";
import { checkoutSource } from "./sources.js";
import { InitFailure, type ToolDeps } from "./tools.js";

export type ReviewInitOptions = {
  agent?: string | undefined;
  environment?: string | undefined;
  finish?: boolean | undefined;
  model?: string | undefined;
  /** False with `--no-pr`. */
  pr: boolean;
  reasoning?: string | undefined;
};

export type ReviewInitDeps = ToolDeps & {
  cliVersion: string;
  cwd: string;
  spawnAttached: SpawnAttachedFn;
  tempDir: string;
};

export function makeDefaultReviewInitDeps(): ReviewInitDeps {
  return {
    cliVersion: packageJson.version,
    cwd: process.cwd(),
    platform: process.platform,
    spawn: defaultSpawn,
    spawnAttached,
    tempDir: tmpdir(),
  };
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
  const isFinishAsked = options.finish ?? false;
  if (options.pr) {
    await setUpByPullRequest({
      ctx,
      deps,
      isFinishAsked,
      planOf,
      repository,
    });
    return;
  }

  const source = await checkoutSource(deps, repository, ctx.fs);
  const plan = await finishSetup(ctx, deps, {
    isFinishAsked,
    isGhReady: github.isGhReady,
    isMerged: false,
    plan: await buildPlan({ ...planOf, source }),
  });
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

/** `qawolf review init`: says what it chose and why, and asks only about steps on GitHub. */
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
