import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { emptyReviewState } from "~/core/review/state.js";
import { startReview } from "~/domains/review/fix/startReview.js";

import type { Conclusion } from "./conclusion.js";
import { finish, type PostOutcome } from "./finish.js";
import { noticesFor } from "./reviewedView.js";
import { setAutoMerge } from "./setAutoMerge.js";
import { takeBackApprovals } from "./takeBack.js";
import type { PostContext, ReviewInputs } from "./types.js";

export async function lookAtTheRest(
  context: PostContext,
  inputs: ReviewInputs,
  { findings, lastLook, notify, readMove }: Conclusion,
): Promise<PostOutcome> {
  const { clients, links, mergeBase, reportProblem, runUrl } = context;
  await takeBackApprovals(
    context,
    inputs.reviews,
    "The newest changes wait for their review.",
  );
  const before = inputs.summary?.state ?? emptyReviewState;
  const autoMergeBy = await setAutoMerge(context, inputs, {
    isReady: false,
    needsPerson: true,
  });
  const reason = await readMove();
  if (reason !== undefined) return { reason, type: "moved" };
  const state = {
    ...before,
    autoMergeBy,
    findings,
    lastLook,
    reviewedBaseBranch: inputs.pullRequest.baseRef,
    reviewedCommit: links.headSha,
    reviewedMergeBase: mergeBase,
  };
  const notices = noticesFor(inputs, notify);
  const posted = await finish(context, inputs, {
    state,
    view: { notices, type: "reviewing" },
  });
  const { pullRequest, repository } = links;
  const started = await startReview({
    github: clients.workflow ?? clients.posting,
    pullRequest,
    repository,
  });
  if (started.type === "ok") return posted;
  reportProblem(reviewPostMessages.reviewNotStarted(pullRequest, started));
  return finish(
    context,
    { ...inputs, summary: posted.summary },
    {
      state: { ...state, findings: before.findings },
      view: {
        notices,
        problem: "The review of the newest changes did not start.",
        runUrl,
        type: "not-reviewed",
      },
    },
  );
}
