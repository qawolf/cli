import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { approvalMarker } from "~/core/review/render/markers.js";

import { ourApprovals, type Review } from "./readReviews.js";
import type { PostContext } from "./types.js";

const workflowLogin = "github-actions[bot]";

/** Approves the reviewed commit once. GitHub can refuse, and then a person has to. */
export async function approve(
  { clients, links, log, repositoryPath, reportProblem }: PostContext,
  reviews: readonly Review[],
): Promise<"fine" | "refused"> {
  const isApproved = ourApprovals(reviews).some(
    ({ commit_id: commit, user }) =>
      commit === links.headSha && user?.login === workflowLogin,
  );
  if (isApproved) return "fine";
  if (clients.workflow === undefined) return "refused";
  const answer = await clients.workflow.request(z.unknown(), {
    body: {
      body: approvalMarker,
      commit_id: links.headSha,
      event: "APPROVE",
    },
    method: "POST",
    path: `${repositoryPath}/pulls/${links.pullRequest}/reviews`,
  });
  if (answer.type === "ok") return "fine";
  if (answer.status === 422 || answer.status === 403)
    log(reviewPostMessages.approvalRefused(answer.message));
  else
    reportProblem(
      reviewPostMessages.refused(
        "approve the pull request",
        answer.message,
        answer.status,
      ),
    );
  return "refused";
}
