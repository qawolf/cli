import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { explainKeyProblem } from "~/core/review/keyProblem.js";
import { skippedResult } from "~/core/review/skipRules.js";

import type { PostOutcome } from "./finish.js";
import { openRun, type RunInput } from "./openRun.js";
import { postNotReviewed } from "./postNotReviewed.js";
import { postReview } from "./postReview.js";
import { postSkipped, type SkippedOutcome } from "./postSkipped.js";
import { readReviewResult } from "./readReviewResult.js";

export async function runReview({
  pullRequest,
  ...input
}: RunInput & { pullRequest: number }): Promise<PostOutcome | SkippedOutcome> {
  const { fs, log, options } = input;
  const opened = await openRun(input, pullRequest);
  if (opened.type === "moved") return opened;
  const { context, inputs, readMove } = opened;
  const hasResult =
    options.headSha !== "" && (await fs.pathExists(options.resultFile));
  if (!hasResult) {
    log(reviewPostMessages.noResult);
    return postNotReviewed(
      context,
      inputs,
      explainKeyProblem(options.keyProblem) ?? "The review left no result.",
    );
  }
  const text = await fs.readFile(options.resultFile);
  const skipped =
    text === skippedResult ? await postSkipped(context, inputs) : undefined;
  if (skipped !== undefined) return skipped;
  const parsed = readReviewResult(text, {
    headSha: context.links.headSha,
    state: inputs.summary?.state,
  });
  if (parsed.type === "invalid") {
    log(reviewPostMessages.badResult(parsed.reason));
    return postNotReviewed(
      context,
      inputs,
      "The review left a result that can’t be used.",
    );
  }
  if (parsed.leftOut.length > 0)
    log(reviewPostMessages.leftOut(parsed.leftOut));
  return postReview(context, inputs, {
    ...parsed.result,
    mayApprove: options.approve,
    readMove,
  });
}
