import { mergesLane } from "~/core/review/autoMerge.js";
import type { ReviewedView } from "~/core/review/render/summaryView.js";
import { holdsTheMerge, noteSettled } from "~/core/review/secondLook.js";
import { emptyReviewState } from "~/core/review/state.js";

import { approve } from "./approve.js";
import type { Conclusion } from "./conclusion.js";
import { decisionsFor } from "./decisionsFor.js";
import { finish, type PostOutcome } from "./finish.js";
import { laneOf } from "./laneOf.js";
import { lookAtTheRest } from "./lookAtTheRest.js";
import { nextState } from "./nextState.js";
import { askReviewer, firstTrusted, pickReviewer } from "./pickReviewer.js";
import { pushFix } from "./pushFix.js";
import { readReviews } from "./readReviews.js";
import { releaseHeldRuns } from "./releaseHeldRuns.js";
import { required } from "./required.js";
import { describeReview } from "./reviewedView.js";
import { setAutoMerge } from "./setAutoMerge.js";
import { setLaneLabel } from "./setLaneLabel.js";
import { settleApprovals } from "./settleApprovals.js";
import type { PostContext, ReviewInputs } from "./types.js";
import { lastFixOf, openFindings, ownSuggestions } from "./updateFindings.js";

/** Makes the lane, the approval, the summary and the check match the findings, then pushes the fix. */
export async function conclude(
  context: PostContext,
  inputs: ReviewInputs,
  conclusion: Conclusion,
): Promise<PostOutcome> {
  const { headSha } = context.links;
  const {
    alwaysSlow,
    autoMerge,
    comments,
    findings,
    fix,
    mayApprove,
    readMove,
    skillPaths,
    verdict,
  } = conclusion;
  const before = inputs.summary?.state ?? emptyReviewState;
  const lastLook =
    conclusion.lastLook &&
    noteSettled(conclusion.lastLook, {
      before: before.findings,
      now: findings,
    });
  const isRestDue = lastLook !== undefined && !findings.some(holdsTheMerge);
  if (isRestDue && fix === undefined)
    return lookAtTheRest(context, inputs, { ...conclusion, lastLook });
  const { reviews } = inputs;
  const blocking = openFindings(findings, "blocking");
  const toDecide = decisionsFor(inputs, findings);
  const isClean = blocking.length === 0;
  const isDone = isClean && fix === undefined;
  const mayMerge = isDone && toDecide.length === 0;
  const decision = laneOf(inputs, verdict, {
    alwaysSlow,
    findings,
    skillPaths,
  });
  const { lane } = decision;
  await setLaneLabel(context, lane);

  const { isStaleApprovalLeft } = await settleApprovals(context, reviews, {
    isClean,
    isDone,
    lane,
  });
  const pick =
    lane === "slow"
      ? await pickReviewer(context, inputs, verdict.owners ?? [])
      : undefined;

  if (isDone) await releaseHeldRuns(context, inputs);
  const isApproving = lane === "fast" && isDone && mayApprove;
  if (isApproving) context.clients.stopWaiting();
  // GitHub counts an approval of an older commit, so look once more right before.
  const reason = await readMove();
  if (reason !== undefined) return { reason, type: "moved" };
  const notGiven = mayApprove ? "fine" : "off";
  const approval = isApproving ? await approve(context, reviews) : notGiven;
  const asked =
    pick && isDone
      ? await askReviewer(context, pick)
      : {
          refused: false,
          reviewer: firstTrusted(pick?.toAsk ?? []) ?? pick?.settledOn,
        };

  const autoMergeBy = await setAutoMerge(context, inputs, {
    isReady: mayMerge && !isStaleApprovalLeft && mergesLane(autoMerge, lane),
    needsPerson: lane === "slow" || approval !== "fine",
  });

  const state = nextState({
    autoMergeBy,
    before,
    checkedComments: conclusion.checkedComments,
    findings,
    lane,
    lastLook,
    reviewedBaseBranch: inputs.pullRequest.baseRef,
    reviewedCommit: headSha,
    reviewedMergeBase: context.mergeBase,
    verdict,
  });
  const view: ReviewedView = {
    ...describeReview(inputs, { comments, decision, findings, verdict }),
    abilities: context.abilities,
    approval,
    blocking,
    fixing: 0,
    fixingSuggestions: 0,
    isRestUnseen: lastLook !== undefined,
    lastFix: lastFixOf(before, findings),
    mergesItself: autoMergeBy !== undefined,
    reviewer: pick?.approver ?? asked.reviewer,
    reviewerRefused: asked.refused,
    suggestions: ownSuggestions(findings),
    toDecide,
    type: "reviewed",
  };
  if (fix === undefined) return finish(context, inputs, { state, view });

  const pushed = await pushFix(context, inputs, {
    fix,
    readMove,
    state,
    view,
  });
  if (pushed.type !== "refused") return pushed.outcome;
  // Without the fix the approval may be due again, so nothing read before counts.
  const { clients, links } = context;
  const now = required(
    await readReviews({
      github: clients.posting,
      number: links.pullRequest,
      repository: links.repository,
    }),
    "list the reviews",
  );
  return conclude(
    context,
    { ...inputs, reviews: now, summary: pushed.summary },
    { ...conclusion, fix: undefined, lastLook },
  );
}
