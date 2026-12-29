import { join } from "node:path";

import { chooseComments } from "~/core/review/comments.js";
import { buildCheckPrompt } from "~/core/review/prompt/buildCheckPrompt.js";
import { buildKeptPrompt } from "~/core/review/prompt/buildKeptPrompt.js";
import { buildReviewPrompt } from "~/core/review/prompt/buildReviewPrompt.js";
import { buildSecondLookPrompt } from "~/core/review/prompt/buildSecondLookPrompt.js";
import type { ReviewPromptInput } from "~/core/review/prompt/types.js";
import { lastReviewedCommit } from "~/core/review/secondLook.js";
import { skipsReview } from "~/core/review/skipRules.js";
import { readFindingsThatLeft } from "~/domains/review/pullRequest/readFindingsThatLeft.js";
import { recoverFindings } from "~/domains/review/pullRequest/recoverFindings.js";

import { writeEarlierFindings } from "./earlierReview.js";
import { readConversation } from "./readConversation.js";
import { skipped } from "./skipped.js";
import type { Prepared, PrepareInput } from "./types.js";
import { hasNewsSince, writeChangeSince } from "./writeChangeSince.js";
import { readOpenPullRequest, writeCode } from "./writeCode.js";

type ReviewOptions = {
  isBaseChanged: boolean;
  isWholeReviewAskedFor: boolean;
  skill: string;
};

export async function prepareReview(
  input: PrepareInput,
  { isBaseChanged, isWholeReviewAskedFor, skill }: ReviewOptions,
): Promise<Prepared> {
  const { folder, ref, runner } = input;
  const read = await readOpenPullRequest(ref);
  if (read.type === "nothing") return read;
  const { mergeBase, pullRequest, summary } = read;
  const { baseRef, headSha } = pullRequest;
  const isStartedByHand = runner.GITHUB_EVENT_NAME === "workflow_dispatch";
  if (!isStartedByHand && skipsReview(skill, pullRequest))
    return { ...skipped(folder), headSha, mergeBase };
  // A second attempt means the first one stopped somewhere, maybe before the check.
  const isAskedFor =
    isBaseChanged || isStartedByHand || runner.GITHUB_RUN_ATTEMPT !== "1";
  const isReviewed =
    lastReviewedCommit(summary?.state) === headSha &&
    summary?.state?.reviewedBaseBranch === baseRef &&
    summary.state.reviewedMergeBase === mergeBase &&
    summary.state.lastLook === undefined;
  if (isReviewed && !isAskedFor)
    return { reason: "This commit is already reviewed.", type: "nothing" };

  const written = await writeCode(input, pullRequest);
  const state = summary?.state;
  const conversation = await readConversation(ref);
  const findings = recoverFindings(state?.findings ?? [], conversation.threads);
  const compared = await readFindingsThatLeft(ref, {
    findings,
    headSha,
    mergeBase,
  });
  const left = compared.type === "ok" ? compared.data : [];
  const { hasOpenBlocker, hasReplyToAnswer, otherComments, ...earlier } =
    await writeEarlierFindings(input, {
      checked: state?.checkedComments ?? [],
      conversation,
      evidence: state?.verdict?.evidence ?? [],
      known: findings.filter((finding) => !left.includes(finding)),
      settledSince: state?.lastLook?.settledSince ?? [],
    });
  const promptInput: ReviewPromptInput = {
    ...written,
    comments: chooseComments(skill),
    earlier,
    otherComments,
  };
  const shared = { headSha, mergeBase, resultFile: written.files.result };
  const ready = { ...shared, type: "ready" } as const;
  const needsFullReview =
    isWholeReviewAskedFor ||
    written.isListCut ||
    compared.type === "failed" ||
    (state?.reviewedBaseBranch ?? baseRef) !== baseRef;
  const sinceLastRun = {
    from: lastReviewedCommit(state),
    headSha,
    mergeBase,
    mergeBaseBefore: state?.reviewedMergeBase ?? mergeBase,
  };
  const lastLook = state?.lastLook;
  const changesSince = needsFullReview
    ? undefined
    : await writeChangeSince(input, {
        ...sinceLastRun,
        ...(lastLook && {
          from: lastLook.commit,
          mergeBaseBefore: lastLook.mergeBase ?? mergeBase,
        }),
      });
  if (changesSince === undefined)
    return {
      ...ready,
      prompt: buildReviewPrompt(promptInput),
      what: "a full review",
    };
  const { isSmall, path } = changesSince;
  const canBaseSettleBlocker =
    hasOpenBlocker && state?.reviewedMergeBase !== mergeBase;
  const mustRun =
    hasReplyToAnswer ||
    canBaseSettleBlocker ||
    isAskedFor ||
    (lastLook === undefined
      ? changesSince.hasNews
      : !hasOpenBlocker || (await hasNewsSince(input, sinceLastRun)));
  if (state?.verdict !== undefined && !mustRun)
    return {
      ...shared,
      prompt: buildKeptPrompt(
        shared.resultFile,
        "The new commits change nothing in this pull request, so its last result still counts.",
      ),
      result:
        lastLook === undefined
          ? { ...state.verdict, findings: [], version: 1 }
          : { settled: [], version: 1 },
      type: "kept",
    };
  const secondLook = {
    changesSince: path,
    isSmallPush: isSmall,
    previousLane: state?.lane,
  };
  const prompt = buildSecondLookPrompt({ ...promptInput, secondLook });
  const { open } = earlier;
  if (!hasOpenBlocker || open === undefined || state?.verdict === undefined)
    return { ...ready, prompt, what: "a second look" };
  const nextPrompt = join(folder, "look-at-everything-new.md");
  await input.fs.writeFile(nextPrompt, prompt);
  return {
    ...ready,
    prompt: buildCheckPrompt({
      changesSince: path,
      files: written.files,
      isBaseNewer: canBaseSettleBlocker,
      nextPrompt,
      openFindings: open,
      subject: written.subject,
    }),
    what: "a check of the open findings",
  };
}
