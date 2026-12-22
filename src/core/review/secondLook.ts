import type { ChangedFile } from "./changedFile.js";
import type { ReviewState } from "./state.js";

/** About one screen of code. Past that, a fresh read finds more than a check of old findings. */
const maxChangedLines = 60;
/** GitHub's comparison stops at this many files. */
const maxComparedFiles = 300;

export type Comparison = {
  files: ChangedFile[];
  /** `ahead` when the new commit only adds to the old one. A rebase is `diverged`. */
  status: string;
};

export const isWholeComparison = ({ files }: Comparison): boolean =>
  files.length < maxComparedFiles;

/** The commit a second look can start from, when an earlier review got to a result. */
export function lastReviewedCommit(
  state: ReviewState | undefined,
): string | undefined {
  if (state === undefined) return undefined;
  const hasResult = state.lane !== undefined || state.findings.length > 0;
  return hasResult ? state.reviewedCommit : undefined;
}

/**
 * What changed since the last review, when that is little enough for a second
 * look. Undefined means a full review.
 */
export function smallChangeSince(
  comparison: Comparison,
  pullRequestFiles: readonly ChangedFile[],
): { files: ChangedFile[]; notInPullRequest: ChangedFile[] } | undefined {
  if (comparison.status !== "ahead") return undefined;
  if (!isWholeComparison(comparison)) return undefined;
  const paths = new Set(pullRequestFiles.map(({ path }) => path));
  const files = comparison.files.filter(({ path }) => paths.has(path));
  const changedLines = files.reduce(
    (total, { additions, deletions }) => total + additions + deletions,
    0,
  );
  if (changedLines > maxChangedLines) return undefined;
  return {
    files,
    notInPullRequest: comparison.files.filter(({ path }) => !paths.has(path)),
  };
}
