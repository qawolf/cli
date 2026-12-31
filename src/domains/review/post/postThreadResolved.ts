import { reviewAgainMessages } from "~/core/messages/reviewAgain.js";
import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { startReview } from "~/domains/review/fix/startReview.js";
import { readMergeBase } from "~/domains/review/pullRequest/readMergeBase.js";
import { readPullRequest } from "~/domains/review/pullRequest/readPullRequest.js";

import {
  readSummary,
  type Summary,
} from "~/domains/review/pullRequest/readSummary.js";
import { reasonToSkip } from "~/domains/review/pullRequest/reasonToSkip.js";
import type { PullRequest } from "~/domains/review/pullRequest/types.js";

import type { RunInput } from "./openRun.js";
import { PostingError, required } from "./required.js";
import { runAnswer } from "./runAnswer.js";

function isOnlyMergeBaseMoved(
  summary: Summary | undefined,
  {
    baseRef,
    headSha,
    mergeBase,
  }: Pick<PullRequest, "baseRef" | "headSha"> & { mergeBase: string },
): boolean {
  const state = summary?.state;
  return (
    state?.reviewedCommit === headSha &&
    (state.reviewedBaseBranch ?? baseRef) === baseRef &&
    (state.reviewedMergeBase ?? mergeBase) !== mergeBase
  );
}

export async function postThreadResolved(
  input: RunInput,
  pullRequest: number,
): Promise<string> {
  const { posting, workflow } = input.clients;
  const { repository } = input.run;
  const ref = { github: posting, number: pullRequest, repository };
  const found = required(await readPullRequest(ref), "show the pull request");
  const skipped = reasonToSkip(found);
  if (skipped !== undefined) return skipped;
  const mergeBase = required(
    await readMergeBase({ github: workflow ?? posting, repository }, found),
    "compare the branches",
  );
  const summary = required(
    await readSummary(ref),
    "list the pull request's comments",
  );
  if (isOnlyMergeBaseMoved(summary, { ...found, mergeBase })) {
    if (workflow === undefined)
      throw new PostingError(reviewPostMessages.noToken);
    const started = await startReview({
      github: workflow,
      pullRequest,
      repository,
    });
    if (started.type === "failed")
      throw new PostingError(
        reviewPostMessages.reviewNotStarted(pullRequest, started),
      );
    return reviewAgainMessages.baseMoved;
  }
  return runAnswer({
    ...input,
    options: { ...input.options, headSha: found.headSha, mergeBase },
    task: { pullRequest, type: "thread-resolved" },
  });
}
