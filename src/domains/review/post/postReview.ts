import { maxFixPasses } from "~/core/review/names.js";
import type { ReviewResult } from "~/core/review/result.js";
import { emptyReviewState } from "~/core/review/state.js";

import { chooseBlockingFixes } from "./chooseFixes.js";
import { conclude } from "./conclude.js";
import type { PostOutcome } from "./finish.js";
import { laneOf } from "./laneOf.js";
import { planFindings } from "./planFindings.js";
import { readSkillRules } from "./readSkillRules.js";
import type { PostContext, ReviewInputs } from "./types.js";
import { updateFindings } from "./updateFindings.js";

type Request = {
  /** False with `--no-approve`. */
  mayApprove: boolean;
  /** Why the pull request is no longer the change that was read, if so. */
  readMove: () => Promise<string | undefined>;
  result: ReviewResult;
};

export async function postReview(
  context: PostContext,
  inputs: ReviewInputs,
  { mayApprove, readMove, result }: Request,
): Promise<PostOutcome> {
  const { canPush, summary, threads } = inputs;
  const { findings: previous, fixPasses } = summary?.state ?? emptyReviewState;
  const rules = await readSkillRules(context);
  const { alwaysSlow, autoMerge } = rules;
  const plan = planFindings({ canPush, previous, result, threads });
  const { lane } = laneOf(inputs, result, { alwaysSlow, findings: plan.known });
  const fix = await chooseBlockingFixes(context, plan, {
    fixPasses,
    lane,
    rules,
  });
  const passesLeft = maxFixPasses - fixPasses - (fix === undefined ? 0 : 1);
  const findings = await updateFindings(context, inputs, {
    fixes: {
      now: new Set(fix?.fixes.map(({ id }) => id)),
      onRequest: (level) =>
        context.fixer !== undefined &&
        (level === "suggestion" || passesLeft > 0),
    },
    plan,
  });
  return conclude(context, inputs, {
    alwaysSlow,
    autoMerge,
    findings,
    fix,
    mayApprove,
    readMove,
    verdict: result,
  });
}
