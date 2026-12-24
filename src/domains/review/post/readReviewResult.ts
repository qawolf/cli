import {
  parseCheckResult,
  type ParsedResult,
  parseReviewResult,
  type ReviewResult,
} from "~/core/review/result.js";
import { holdsTheMerge } from "~/core/review/secondLook.js";
import type { LastLook, ReviewState } from "~/core/review/state.js";

type Read = { lastLook?: LastLook; result: ReviewResult };

function lastLookOf(
  { lastLook, reviewedCommit, reviewedMergeBase }: ReviewState,
  headSha: string,
): LastLook | undefined {
  if (lastLook !== undefined) return lastLook;
  if (reviewedCommit === undefined || reviewedCommit === headSha)
    return undefined;
  return {
    commit: reviewedCommit,
    mergeBase: reviewedMergeBase,
    settledSince: [],
  };
}

export function readReviewResult(
  text: string,
  { headSha, state }: { headSha: string; state: ReviewState | undefined },
): ParsedResult<Read> {
  const review = parseReviewResult(text);
  if (review.type === "valid")
    return { ...review, result: { result: review.result } };
  const check = parseCheckResult(text);
  const lastLook = state && lastLookOf(state, headSha);
  const isCheck =
    state?.lastLook !== undefined || state?.findings.some(holdsTheMerge);
  if (
    check.type === "invalid" ||
    state?.verdict === undefined ||
    lastLook === undefined ||
    !isCheck
  )
    return review;
  const { settled, stillOpen } = check.result;
  const result = {
    ...state.verdict,
    findings: [],
    settled,
    stillOpen,
    version: 1 as const,
  };
  return { ...check, result: { lastLook, result } };
}
