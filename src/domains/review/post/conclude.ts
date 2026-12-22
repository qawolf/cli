import { type AutoMerge, mergesLane } from "~/core/review/autoMerge.js";
import type { ReviewedView } from "~/core/review/render/summaryView.js";
import {
  emptyReviewState,
  type FindingState,
  type Verdict,
} from "~/core/review/state.js";
import type { PreparedFixes } from "~/domains/review/fix/prepareFixes.js";

import { approve } from "./approve.js";
import { finish, type PostOutcome } from "./finish.js";
import { laneOf } from "./laneOf.js";
import { nextState } from "./nextState.js";
import { askReviewer, firstTrusted, pickReviewer } from "./pickReviewer.js";
import { pushFix } from "./pushFix.js";
import { readReviews } from "./readReviews.js";
import { releaseHeldRuns } from "./releaseHeldRuns.js";
import { required } from "./required.js";
import { setAutoMerge } from "./setAutoMerge.js";
import { setLaneLabel } from "./setLaneLabel.js";
import { takeBackApprovals, takeBackOlderApprovals } from "./takeBack.js";
import type { PostContext, ReviewInputs } from "./types.js";
import { lastFixOf, openFindings } from "./updateFindings.js";

export type Conclusion = {
  alwaysSlow: readonly string[];
  autoMerge: AutoMerge;
  /** As they now stand. */
  findings: FindingState[];
  /** Pushed last, once the summary says so. */
  fix?: PreparedFixes | undefined;
  /** False with `--no-approve`. */
  mayApprove: boolean;
  /** The pull request's head right now. */
  readHead: () => Promise<string>;
  verdict: Verdict;
};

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
    findings,
    fix,
    mayApprove,
    readHead,
    verdict,
  } = conclusion;
  const { reviews } = inputs;
  const blocking = openFindings(findings, "blocking");
  const isClean = blocking.length === 0;
  const isDone = isClean && fix === undefined;
  const { lane, reason } = laneOf(inputs, verdict, { alwaysSlow, findings });
  await setLaneLabel(context, lane);

  if (lane === "slow" || !isDone)
    await takeBackApprovals(
      context,
      reviews,
      isDone
        ? "The newest commit is in the Slow lane, so a person has to approve it."
        : isClean
          ? "A fix is being pushed, so the approval waits for its review."
          : "The newest commit has a blocking finding.",
    );
  else await takeBackOlderApprovals(context, reviews);
  const pick =
    lane === "slow"
      ? await pickReviewer(context, inputs, verdict.owners ?? [])
      : undefined;

  // GitHub counts an approval of an older commit, so look once more right before.
  const head = await readHead();
  if (head !== headSha) return { headSha: head, type: "moved" };
  if (isDone) await releaseHeldRuns(context, inputs);
  const approval =
    lane === "fast" && isDone && mayApprove
      ? await approve(context, reviews)
      : "fine";
  const asked =
    pick && isDone
      ? await askReviewer(context, pick)
      : {
          refused: false,
          reviewer: firstTrusted(pick?.toAsk ?? []) ?? pick?.settledOn,
        };

  const autoMergeBy = await setAutoMerge(context, inputs, {
    isReady: isDone && mergesLane(autoMerge, lane),
    needsPerson: lane === "slow" || !mayApprove || approval === "refused",
  });

  const before = inputs.summary?.state ?? emptyReviewState;
  const state = nextState({
    autoMergeBy,
    before,
    findings,
    lane,
    reviewedCommit: headSha,
    verdict,
  });
  const view: ReviewedView = {
    abilities: context.abilities,
    approval,
    blocking,
    changedPaths: inputs.changedFiles.map(({ path }) => path),
    fixing: 0,
    fixingSuggestions: 0,
    lane,
    laneReason: reason,
    lastFix: lastFixOf(before, findings),
    mergesItself: autoMergeBy !== undefined,
    reviewer: pick?.approver ?? asked.reviewer,
    reviewerRefused: asked.refused,
    risk: verdict.risk,
    suggestions: openFindings(findings, "suggestion"),
    type: "reviewed",
    whereToLook: verdict.whereToLook ?? [],
  };
  if (fix === undefined) return finish(context, inputs, { state, view });

  const pushed = await pushFix(context, inputs, {
    fix,
    readHead,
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
    { ...conclusion, fix: undefined },
  );
}
