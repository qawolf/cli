import type { FindingState, ReviewState } from "./state.js";

export const holdsTheMerge = ({ level, status }: FindingState): boolean =>
  level === "blocking" && status === "open";

/** The commit a second look can start from, when an earlier review got to a result. */
export function lastReviewedCommit(
  state: ReviewState | undefined,
): string | undefined {
  if (state === undefined) return undefined;
  const hasResult = state.lane !== undefined || state.findings.length > 0;
  return hasResult ? state.reviewedCommit : undefined;
}
