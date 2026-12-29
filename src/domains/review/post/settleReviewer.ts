import type { FindingState } from "~/core/review/state.js";

import {
  askReviewer,
  type Asked,
  firstTrusted,
  type ReviewerPick,
} from "./pickReviewer.js";
import { threadOf } from "./planFindings.js";
import type { PostContext, ReviewInputs } from "./types.js";

const isSomeoneLeftToAsk = ({ settledOn, toAsk }: ReviewerPick) =>
  toAsk.length > 0 || settledOn === undefined;

function countOpenSuggestions(
  { summary, threads }: ReviewInputs,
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
    context.waitsForThreads && pick !== undefined && isSomeoneLeftToAsk(pick);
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
