import { join } from "node:path";

import type { ChangedFile } from "~/core/review/changedFile.js";
import { renderDiff } from "~/core/review/prompt/dataFiles.js";
import {
  isWholeComparison,
  smallChangeSince,
} from "~/core/review/secondLook.js";
import type { ReviewState } from "~/core/review/state.js";
import { compareCommits } from "~/domains/review/pullRequest/readChangedFiles.js";
import { readWhoCanPush } from "~/domains/review/pullRequest/readPeople.js";
import { readReviewThreads } from "~/domains/review/pullRequest/readReviewThreads.js";

import { dataOf } from "./failure.js";
import { peopleIn, withReplies } from "./openFindings.js";
import type { PrepareInput } from "./types.js";

/**
 * A full review gets these too. Without them, the agent would post the same
 * problem again in other words, and an old finding could never be settled.
 */
export async function writeOpenFindings(
  { folder, fs, ref }: PrepareInput,
  state: ReviewState | undefined,
): Promise<string | undefined> {
  const findings = (state?.findings ?? []).filter(
    ({ status }) => status === "open" || status === "disputed",
  );
  if (findings.length === 0) return undefined;
  const threads = dataOf(await readReviewThreads(ref), "read the threads");
  const canPush = dataOf(
    await readWhoCanPush({ ...ref, logins: peopleIn(threads) }),
    "read who can push",
  );
  const path = join(folder, "open-findings.json");
  const content = withReplies({ canPush, findings, threads });
  await fs.writeFile(path, `${JSON.stringify(content, undefined, 2)}\n`);
  return path;
}

const namesOf = ({ path, previousPath }: ChangedFile): string[] =>
  previousPath === undefined ? [path] : [path, previousPath];

async function cameWithTheBaseBranch(
  ref: PrepareInput["ref"],
  {
    baseSha,
    files,
    from,
  }: { baseSha: string; files: readonly ChangedFile[]; from: string },
): Promise<boolean> {
  if (files.length === 0) return true;
  const before = await compareCommits({ ...ref, from: baseSha, to: from });
  if (before.type === "failed" || !isWholeComparison(before.data)) return false;
  const wereChanged = new Set(before.data.files.flatMap(namesOf));
  return !files.flatMap(namesOf).some((name) => wereChanged.has(name));
}

async function isOnlyNewerBase(
  ref: PrepareInput["ref"],
  { from, to }: { from: string; to: string },
): Promise<boolean> {
  if (from === to) return true;
  const answer = await compareCommits({ ...ref, from, to });
  return answer.type === "ok" && answer.data.status === "ahead";
}

/** Undefined when the whole pull request has to be read again. */
export async function writeSmallChange(
  { folder, fs, ref }: PrepareInput,
  {
    baseSha,
    files,
    from,
    headSha,
    mergeBase,
    mergeBaseBefore,
  }: {
    baseSha: string;
    files: readonly ChangedFile[];
    from: string | undefined;
    headSha: string;
    mergeBase: string;
    mergeBaseBefore: string;
  },
): Promise<string | undefined> {
  if (from === undefined || from === headSha) return undefined;
  const comparison = await compareCommits({ ...ref, from, to: headSha });
  // The old commit can be gone after a force push. A full review is always right.
  if (comparison.type === "failed") return undefined;
  const change = smallChangeSince(comparison.data, files);
  if (change === undefined || change.files.length === 0) return undefined;
  const isComplete = await cameWithTheBaseBranch(ref, {
    baseSha,
    files: change.notInPullRequest,
    from,
  });
  const bases = { from: mergeBaseBefore, to: mergeBase };
  if (!isComplete || !(await isOnlyNewerBase(ref, bases))) return undefined;
  // The agent reads only this file for what is new, so nothing may be missing from it.
  const isAllShown = change.files.every(({ patch }) => patch !== undefined);
  const diff = isAllShown
    ? renderDiff(change.files, { withGenerated: true })
    : undefined;
  if (diff === undefined) return undefined;
  const path = join(folder, "changes-since-last-review.patch");
  await fs.writeFile(path, diff);
  return path;
}
