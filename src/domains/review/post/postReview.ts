import type { Comments } from "~/core/review/comments.js";
import { maxFixPasses } from "~/core/review/names.js";
import type { ReviewResult } from "~/core/review/result.js";
import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import {
  emptyReviewState,
  type FindingState,
  type LastLook,
} from "~/core/review/state.js";
import { readFindingsThatLeft } from "~/domains/review/pullRequest/readFindingsThatLeft.js";
import { recoverFindings } from "~/domains/review/pullRequest/recoverFindings.js";

import { chooseBlockingFixes } from "./chooseFixes.js";
import { conclude } from "./conclude.js";
import type { PostOutcome } from "./finish.js";
import { laneOf } from "./laneOf.js";
import { planFindings } from "./planFindings.js";
import { readSkillRules } from "./readSkillRules.js";
import { sayStillOpen } from "./sayStillOpen.js";
import type { PostContext, ReviewInputs } from "./types.js";
import { updateFindings } from "./updateFindings.js";

type Request = {
  lastLook?: LastLook | undefined;
  /** False with `--no-approve`. */
  mayApprove: boolean;
  /** Why the pull request is no longer the change that was read, if so. */
  readMove: () => Promise<string | undefined>;
  result: ReviewResult;
};

async function readLeft(
  { clients, links, log, mergeBase }: PostContext,
  findings: readonly FindingState[],
): Promise<FindingState[]> {
  if (mergeBase === undefined) return [];
  const answer = await readFindingsThatLeft(
    {
      github: clients.workflow ?? clients.posting,
      repository: links.repository,
    },
    { findings, headSha: links.headSha, mergeBase },
  );
  if (answer.type === "ok") return answer.data;
  log(reviewPostMessages.filesNotCompared(answer.message));
  return [];
}

function keepWanted(result: ReviewResult, comments: Comments): ReviewResult {
  if (comments !== "blocking") return result;
  const findings = result.findings.filter(({ level }) => level === "blocking");
  return { ...result, findings };
}

export async function postReview(
  opened: PostContext,
  inputs: ReviewInputs,
  { lastLook, mayApprove, readMove, result: written }: Request,
): Promise<PostOutcome> {
  const { pullRequest, summary, threads } = inputs;
  const { baseRef } = pullRequest;
  const {
    findings: known,
    fixPasses,
    reviewedBaseBranch = baseRef,
    verdict,
  } = summary?.state ?? emptyReviewState;
  const previous = recoverFindings(known, threads);
  const leftPullRequest = await readLeft(opened, previous);
  const rules = await readSkillRules(opened);
  const links = { ...opened.links, skillFile: rules.skillFile };
  const context = { ...opened, links };
  const { alwaysSlow, autoMerge, comments, skillPaths } = rules;
  const wanted = keepWanted(written, comments);
  const previousEvidence =
    reviewedBaseBranch === baseRef ? verdict?.evidence : undefined;
  const result = { ...wanted, evidence: wanted.evidence ?? previousEvidence };
  const plan = planFindings(inputs, { leftPullRequest, previous, result });
  const { lane } = laneOf(inputs, result, {
    alwaysSlow,
    findings: plan.known,
    skillPaths,
  });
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
  await sayStillOpen(context, inputs, {
    findings,
    stillOpen: result.stillOpen,
  });
  return conclude(context, inputs, {
    alwaysSlow,
    autoMerge,
    checkedComments: result.checkedComments,
    comments,
    findings,
    fix,
    lastLook,
    mayApprove,
    notify: rules.notify,
    readMove,
    skillPaths,
    verdict: result,
  });
}
