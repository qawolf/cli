import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";

import { ourApprovals, type Review } from "./readReviews.js";
import { withEitherClient } from "./required.js";
import type { PostContext } from "./types.js";

type TakeBackContext = Pick<
  PostContext,
  "clients" | "links" | "repositoryPath" | "reportProblem"
>;

/** GitHub keeps an approval after a push, so an old one could let this commit merge. */
export async function takeBackApprovals(
  { clients, links, repositoryPath, reportProblem }: TakeBackContext,
  reviews: readonly Review[],
  why: string,
): Promise<boolean> {
  const approvingApp = clients.approvers.find(
    ({ login }) => login !== "github-actions[bot]",
  );
  const dismissers = {
    posting: approvingApp?.github ?? clients.posting,
    workflow: clients.workflow,
  };
  const refused: number[] = [];
  for (const { id } of ourApprovals(reviews)) {
    const answer = await withEitherClient(dismissers, (client) =>
      client.request(z.unknown(), {
        body: { event: "DISMISS", message: why },
        method: "PUT",
        path: `${repositoryPath}/pulls/${links.pullRequest}/reviews/${id}/dismissals`,
      }),
    );
    if (answer.type === "ok") continue;
    refused.push(id);
    reportProblem(
      reviewPostMessages.refused(
        "take back this review's earlier approval",
        answer.message,
        answer.status,
      ),
    );
  }
  return refused.length === 0;
}

export async function takeBackOutdatedApprovals(
  context: TakeBackContext,
  reviews: readonly Review[],
  { isBaseChanged }: { isBaseChanged: boolean },
): Promise<number> {
  const outdated = ourApprovals(reviews).filter(
    ({ commit_id: commit }) =>
      isBaseChanged || commit !== context.links.headSha,
  );
  await takeBackApprovals(
    context,
    outdated,
    isBaseChanged
      ? "This approval is for another base branch. The pull request gets a new review."
      : "This approval is for an older commit. The newest one gets its own review.",
  );
  return outdated.length;
}
