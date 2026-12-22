import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { readPullRequest } from "~/domains/review/pullRequest/readPullRequest.js";

import { readReviews } from "./readReviews.js";
import { required } from "./required.js";
import { takeBackOlderApprovals } from "./takeBack.js";
import type { Clients, PostContext } from "./types.js";

export async function takeBackOlder({
  clients,
  pullRequest,
  reportProblem,
  repository,
  serverUrl,
}: Pick<PostContext, "reportProblem"> & {
  clients: Clients;
  pullRequest: number;
  repository: string;
  serverUrl: string;
}): Promise<string> {
  const ref = { github: clients.posting, number: pullRequest, repository };
  const { headSha } = required(
    await readPullRequest(ref),
    "show the pull request",
  );
  const reviews = required(await readReviews(ref), "list the reviews");
  const count = await takeBackOlderApprovals(
    {
      clients,
      links: { headSha, pullRequest, repository, serverUrl },
      reportProblem,
      repositoryPath: `/repos/${repository}`,
    },
    reviews,
  );
  return reviewPostMessages.olderApprovals(count);
}
