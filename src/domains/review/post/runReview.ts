import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { parseReviewResult } from "~/core/review/result.js";

import type { PostOutcome } from "./finish.js";
import { openRun, type RunInput } from "./openRun.js";
import { postNotReviewed } from "./postNotReviewed.js";
import { postReview } from "./postReview.js";
import { readRunStart } from "./readRunStart.js";

export async function runReview({
  pullRequest,
  ...input
}: RunInput & { pullRequest: number }): Promise<PostOutcome> {
  const { fs, log, options } = input;
  const opened = await openRun(input, pullRequest);
  if (opened.type === "moved") return opened;
  const { inputs, readHead } = opened;
  const context = {
    ...opened.context,
    reviewStartedAt: await readRunStart(opened.context, input.run.runId),
  };
  const hasResult =
    options.headSha !== "" && (await fs.pathExists(options.resultFile));
  if (!hasResult) {
    log(reviewPostMessages.noResult);
    return postNotReviewed(context, inputs, "The review left no result.");
  }
  const parsed = parseReviewResult(await fs.readFile(options.resultFile));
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
    mayApprove: options.approve,
    readHead,
    result: parsed.result,
  });
}
