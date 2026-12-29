import type { FindingState } from "~/core/review/state.js";
import { readReviewThreads } from "~/domains/review/pullRequest/readReviewThreads.js";

import type { PostOutcome } from "./finish.js";
import {
  askReviewer,
  type Asked,
  firstTrusted,
  type ReviewerPick,
} from "./pickReviewer.js";
import { threadOf } from "./planFindings.js";
import { refOf } from "./refOf.js";
import { required } from "./required.js";
import type { PostContext, ReviewInputs } from "./types.js";

function countOpenSuggestions(
  { summary, threads }: Pick<ReviewInputs, "summary" | "threads">,
  findings: readonly FindingState[],
): number {
  const postedEarlier = new Set(
    summary?.state?.findings.map(({ commentId }) => commentId),
  );
  return findings.filter((finding) => {
    const { commentId, level, startedBy, status } = finding;
    const isOurs = commentId !== undefined && startedBy === undefined;
    if (!isOurs || level !== "suggestion" || status !== "open") return false;
    const thread = threadOf(finding, threads);
    const isPostedInThisRun =
      thread === undefined && !postedEarlier.has(commentId);
    return isPostedInThisRun || thread?.isResolved === false;
  }).length;
}

export async function settleReviewer(
  context: PostContext,
  inputs: ReviewInputs,
  {
    findings,
    isDone,
    pick,
  }: {
    findings: readonly FindingState[];
    isDone: boolean;
    pick: ReviewerPick | undefined;
  },
): Promise<Asked & { suggestionsBefore: number }> {
  const isWaiting =
    context.waitsForThreads &&
    pick !== undefined &&
    pick.approver === undefined &&
    pick.toAsk.length > 0;
  const suggestionsBefore = isWaiting
    ? countOpenSuggestions(inputs, findings)
    : 0;
  if (pick && isDone && suggestionsBefore === 0)
    return { ...(await askReviewer(context, pick)), suggestionsBefore };
  return {
    refused: false,
    reviewer: firstTrusted(pick?.toAsk ?? []) ?? pick?.settledOn,
    suggestionsBefore,
  };
}

export async function readIfSettledMeanwhile(
  context: PostContext,
  inputs: ReviewInputs,
  {
    findings,
    posted,
  }: {
    findings: readonly FindingState[];
    posted: Extract<PostOutcome, { type: "posted" }>;
  },
): Promise<ReviewInputs | undefined> {
  const threads = required(
    await readReviewThreads(refOf(context)),
    "list the review threads",
  );
  const now = { ...inputs, summary: posted.summary, threads };
  return countOpenSuggestions(now, findings) === 0 ? now : undefined;
}
