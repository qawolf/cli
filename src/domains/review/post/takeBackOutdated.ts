import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { readPullRequest } from "~/domains/review/pullRequest/readPullRequest.js";

import { postCheck } from "./postCheck.js";
import { readReviews } from "./readReviews.js";
import { required } from "./required.js";
import { takeBackOutdatedApprovals } from "./takeBack.js";
import type { Clients, PostContext } from "./types.js";

export async function takeBackOutdated({
  clients,
  isBaseChanged,
  pullRequest,
  reportProblem,
  repository,
  serverUrl,
}: Pick<PostContext, "reportProblem"> & {
  clients: Clients;
  isBaseChanged: boolean;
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
  const repositoryPath = `/repos/${repository}`;
  if (isBaseChanged)
    await postCheck({
      clients,
      commit: headSha,
      conclusion: "pending",
      pullRequest,
      repositoryPath,
      text: reviewPostMessages.baseChangedCheck,
      url: `${serverUrl}/${repository}/pull/${String(pullRequest)}`,
      what: "Open the pull request",
    });
  const count = await takeBackOutdatedApprovals(
    {
      clients,
      links: { headSha, pullRequest, repository, serverUrl },
      reportProblem,
      repositoryPath,
    },
    reviews,
    { isBaseChanged },
  );
  return reviewPostMessages.outdatedApprovals(count);
}
