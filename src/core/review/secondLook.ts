import type { ReviewState } from "./state.js";

/** The commit a second look can start from, when an earlier review got to a result. */
export function lastReviewedCommit(
  state: ReviewState | undefined,
): string | undefined {
  if (state === undefined) return undefined;
  const hasResult = state.lane !== undefined || state.findings.length > 0;
  return hasResult ? state.reviewedCommit : undefined;
}
