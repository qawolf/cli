import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import type { PullRequestFacts } from "~/core/review/setup/renderPullRequestBody.js";
import type { CommandContext } from "~/shell/commandContext.js";

import type { Plan } from "./buildPlan.js";
import type { ReviewInitDeps } from "./index.js";
import { listSetupSteps } from "./listSetupSteps.js";
import { InitFailure } from "./tools.js";

export type FinishedPlan = Plan & {
  canFinish: readonly string[];
  finished: readonly string[];
};

function factsAfter(
  facts: PullRequestFacts,
  done: ReadonlySet<string>,
): PullRequestFacts {
  return {
    ...facts,
    isAutoMergeAllowed: facts.isAutoMergeAllowed || done.has("auto-merge"),
    isCheckRequired: facts.isCheckRequired || done.has("required-check"),
    isEnvironmentThere: facts.isEnvironmentThere || done.has("environment"),
    missingSecrets: facts.missingSecrets.filter((name) => !done.has(name)),
  };
}

export async function finishSetup(
  ctx: CommandContext,
  deps: ReviewInitDeps,
  {
    isFinishAsked,
    isGhReady,
    isMerged,
    plan,
  }: {
    isFinishAsked: boolean;
    isGhReady: boolean;
    isMerged: boolean;
    plan: Plan;
  },
): Promise<FinishedPlan> {
  const steps = isGhReady ? listSetupSteps(deps, plan.facts, { isMerged }) : [];
  const canAsk = ctx.isInteractive && ctx.outputMode === "human";
  const done = new Set<string>();
  for (const { id, needs, needsTerminal, question, run } of steps) {
    if (needs !== undefined && !done.has(needs)) continue;
    if (!canAsk && (needsTerminal || !isFinishAsked)) continue;
    const answer = await ctx.ui.confirm(question, { yes: isFinishAsked });
    if (!answer.ok) throw new InitFailure(reviewInitMessages.stopped);
    if (!answer.value) continue;
    const problem = await run();
    if (problem === undefined) done.add(id);
    else ctx.ui.warn(reviewInitMessages.stepFailed(problem));
  }
  return {
    ...plan,
    canFinish: steps
      .filter(({ id, needsTerminal }) => !needsTerminal && !done.has(id))
      .map(({ question }) => question),
    facts: factsAfter(plan.facts, done),
    finished: [...done],
  };
}
