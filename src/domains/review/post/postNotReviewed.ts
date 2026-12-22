import { emptyReviewState } from "~/core/review/state.js";

import { finish, type PostOutcome } from "./finish.js";
import { setAutoMerge } from "./setAutoMerge.js";
import { setLaneLabel } from "./setLaneLabel.js";
import { takeBackApprovals } from "./takeBack.js";
import type { PostContext, ReviewInputs } from "./types.js";

/** With no usable result the check fails, and a person has to approve. */
export async function postNotReviewed(
  context: PostContext,
  inputs: ReviewInputs,
  problem: string,
): Promise<PostOutcome> {
  await takeBackApprovals(
    context,
    inputs.reviews,
    "The newest commit was not reviewed, so a person has to approve it.",
  );
  await setLaneLabel(context, "slow");
  const autoMergeBy = await setAutoMerge(context, inputs, {
    isReady: false,
    needsPerson: true,
  });
  // What was open stays open: the next review still has to settle it.
  const before = inputs.summary?.state ?? emptyReviewState;
  return finish(context, inputs, {
    state: { ...before, autoMergeBy, lane: "slow", verdict: undefined },
    view: { problem, runUrl: context.runUrl, type: "not-reviewed" },
  });
}
