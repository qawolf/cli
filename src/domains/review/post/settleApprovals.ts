import type { Lane } from "~/core/review/result.js";

import type { Review } from "./readReviews.js";
import { takeBackApprovals, takeBackOutdatedApprovals } from "./takeBack.js";
import type { PostContext } from "./types.js";

export async function settleApprovals(
  context: PostContext,
  reviews: readonly Review[],
  { isClean, isDone, lane }: { isClean: boolean; isDone: boolean; lane: Lane },
): Promise<{ isStaleApprovalLeft: boolean }> {
  if (lane === "fast" && isDone) {
    await takeBackOutdatedApprovals(context, reviews, {
      isBaseChanged: false,
    });
    return { isStaleApprovalLeft: false };
  }
  const areAllGone = await takeBackApprovals(
    context,
    reviews,
    isDone
      ? "The newest commit is in the Slow lane, so a person has to approve it."
      : isClean
        ? "A fix is being pushed, so the approval waits for its review."
        : "The newest commit has a blocking finding.",
  );
  return { isStaleApprovalLeft: !areAllGone };
}
