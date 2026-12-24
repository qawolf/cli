import type { FindingState, LastLook, ReviewState } from "./state.js";

export const holdsTheMerge = ({ level, status }: FindingState): boolean =>
  level === "blocking" && status === "open";

export const isUpToPerson = ({ status }: FindingState): boolean =>
  status === "deferred" || status === "disputed";

export const isUnsettled = (finding: FindingState): boolean =>
  finding.status === "open" || isUpToPerson(finding);

export function noteSettled(
  lastLook: LastLook,
  {
    before,
    now,
  }: { before: readonly FindingState[]; now: readonly FindingState[] },
): LastLook {
  const wasUnsettled = new Set(before.filter(isUnsettled).map(({ id }) => id));
  const settled = now.filter(
    (finding) => !isUnsettled(finding) && wasUnsettled.has(finding.id),
  );
  const settledSince = new Set([
    ...lastLook.settledSince,
    ...settled.map(({ id }) => id),
  ]);
  return { ...lastLook, settledSince: [...settledSince] };
}

/** The commit a second look can start from, when an earlier review got to a result. */
export function lastReviewedCommit(
  state: ReviewState | undefined,
): string | undefined {
  if (state === undefined) return undefined;
  const hasResult = state.lane !== undefined || state.findings.length > 0;
  return hasResult ? state.reviewedCommit : undefined;
}
