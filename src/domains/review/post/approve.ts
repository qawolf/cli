import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { approvalMarker } from "~/core/review/render/markers.js";

import { ourApprovals, type Review } from "./readReviews.js";
import type { PostContext } from "./types.js";

const isRefusal = ({ status }: { status: number }) =>
  status === 422 || status === 403;

/** Approves the reviewed commit once. GitHub can refuse, and then a person has to. */
export async function approve(
  { clients, links, log, repositoryPath, reportProblem }: PostContext,
  reviews: readonly Review[],
): Promise<"fine" | "refused"> {
  const isApproved = ourApprovals(reviews).some(
    ({ commit_id: commit, user }) =>
      commit === links.headSha &&
      clients.approvers.some(({ login }) => login === user?.login),
  );
  if (isApproved) return "fine";
  const failures: { login: string; message: string; status: number }[] = [];
  for (const { github, login } of clients.approvers) {
    const answer = await github.request(z.unknown(), {
      body: {
        body: approvalMarker,
        commit_id: links.headSha,
        event: "APPROVE",
      },
      method: "POST",
      path: `${repositoryPath}/pulls/${links.pullRequest}/reviews`,
    });
    if (answer.type === "ok") return "fine";
    failures.push({ login, message: answer.message, status: answer.status });
  }
  const refusals = failures.filter(isRefusal);
  if (refusals.length > 0) log(reviewPostMessages.approvalRefused(refusals));
  for (const { message, status } of failures.filter((one) => !isRefusal(one)))
    reportProblem(
      reviewPostMessages.refused("approve the pull request", message, status),
    );
  return "refused";
}
