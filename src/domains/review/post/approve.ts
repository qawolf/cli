import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { approvalMarker } from "~/core/review/render/markers.js";

import { ourApprovals, type Review } from "./readReviews.js";
import type { PostContext } from "./types.js";

type Failure = { message: string; status: number };

const isRateLimit = ({ status }: Failure) => status === 429;
const isRefusal = ({ status }: Failure) => status === 403 || status === 422;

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
  const reportFailure = ({ message, status }: Failure) =>
    reportProblem(
      reviewPostMessages.refused("approve the pull request", message, status),
    );
  const refusals: (Failure & { login: string })[] = [];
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
    if (!isRefusal(answer) && !isRateLimit(answer)) {
      reportFailure(answer);
      return "refused";
    }
    refusals.push({ login, message: answer.message, status: answer.status });
  }
  const limited = refusals.find(isRateLimit);
  if (limited) reportFailure(limited);
  else if (refusals.length > 0)
    log(reviewPostMessages.approvalRefused(refusals));
  return "refused";
}
