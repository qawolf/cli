import { buildKeptPrompt } from "~/core/review/prompt/buildKeptPrompt.js";
import { buildReviewPrompt } from "~/core/review/prompt/buildReviewPrompt.js";
import { buildSecondLookPrompt } from "~/core/review/prompt/buildSecondLookPrompt.js";
import type { ReviewPromptInput } from "~/core/review/prompt/types.js";
import { lastReviewedCommit } from "~/core/review/secondLook.js";
import { readFindingsThatLeft } from "~/domains/review/pullRequest/readFindingsThatLeft.js";

import { writeEarlierFindings } from "./earlierReview.js";
import type { Prepared, PrepareInput } from "./types.js";
import { writeChangeSince } from "./writeChangeSince.js";
import { readOpenPullRequest, writeCode } from "./writeCode.js";

type ReviewOptions = {
  canKeepResult: boolean;
  isBaseChanged: boolean;
};

export async function prepareReview(
  input: PrepareInput,
  { canKeepResult, isBaseChanged }: ReviewOptions,
): Promise<Prepared> {
  const { ref, runner } = input;
  const read = await readOpenPullRequest(ref);
  if (read.type === "nothing") return read;
  const { mergeBase, pullRequest, summary } = read;
  const { baseRef, headSha } = pullRequest;
  // A second attempt means the first one stopped somewhere, maybe before the check.
  const isAskedFor =
    isBaseChanged ||
    runner.GITHUB_EVENT_NAME === "workflow_dispatch" ||
    runner.GITHUB_RUN_ATTEMPT !== "1";
  const isReviewed =
    lastReviewedCommit(summary?.state) === headSha &&
    summary?.state?.reviewedBaseBranch === baseRef &&
    summary.state.reviewedMergeBase === mergeBase;
  if (isReviewed && !isAskedFor)
    return { reason: "This commit is already reviewed.", type: "nothing" };

  const written = await writeCode(input, pullRequest);
  const state = summary?.state;
  const findings = state?.findings ?? [];
  const compared = await readFindingsThatLeft(ref, {
    findings,
    headSha,
    mergeBase,
  });
  const left = compared.type === "ok" ? compared.data : [];
  const { hasOpenBlocker, hasReplyToAnswer, ...earlier } =
    await writeEarlierFindings(
      input,
      findings.filter((finding) => !left.includes(finding)),
    );
  const promptInput: ReviewPromptInput = { ...written, earlier };
  const shared = { headSha, mergeBase, resultFile: written.files.result };
  const ready = { ...shared, type: "ready" } as const;
  const needsFullReview =
    written.isListCut ||
    compared.type === "failed" ||
    left.length > 0 ||
    (state?.reviewedBaseBranch ?? baseRef) !== baseRef;
  const changesSince = needsFullReview
    ? undefined
    : await writeChangeSince(input, {
        from: lastReviewedCommit(state),
        headSha,
        mergeBase,
        mergeBaseBefore: state?.reviewedMergeBase ?? mergeBase,
      });
  if (changesSince === undefined)
    return {
      ...ready,
      prompt: buildReviewPrompt(promptInput),
      what: "a full review",
    };
  const { hasNews, isSmall, path } = changesSince;
  const canBaseSettleBlocker =
    hasOpenBlocker && state?.reviewedMergeBase !== mergeBase;
  if (
    canKeepResult &&
    state?.verdict !== undefined &&
    !(hasNews || hasReplyToAnswer || canBaseSettleBlocker || isAskedFor)
  )
    return {
      ...shared,
      prompt: buildKeptPrompt(shared.resultFile),
      result: { ...state.verdict, findings: [], version: 1 },
      type: "kept",
    };
  const secondLook = {
    changesSince: path,
    isSmallPush: isSmall,
    previousLane: state?.lane,
  };
  return {
    ...ready,
    prompt: buildSecondLookPrompt({ ...promptInput, secondLook }),
    what: "a second look",
  };
}
