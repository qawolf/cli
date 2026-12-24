import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { readPullRequest } from "~/domains/review/pullRequest/readPullRequest.js";

import { postCheck } from "./postCheck.js";
import { readReviews } from "./readReviews.js";
import { required } from "./required.js";
import { takeBackOutdatedApprovals } from "./takeBack.js";
import type { Clients, PostContext } from "./types.js";

export type Retarget = { baseRef: string; headSha: string };

export async function takeBackOutdated({
  clients,
  pullRequest,
  reportProblem,
  repository,
  retarget,
  serverUrl,
}: Pick<PostContext, "reportProblem"> & {
  clients: Clients;
  pullRequest: number;
  repository: string;
  retarget: Retarget | undefined;
  serverUrl: string;
}): Promise<string> {
  const ref = { github: clients.posting, number: pullRequest, repository };
  const { baseRef, headSha } = required(
    await readPullRequest(ref),
    "show the pull request",
  );
  const reviews = required(await readReviews(ref), "list the reviews");
  const repositoryPath = `/repos/${repository}`;
  const isBaseChanged =
    retarget?.headSha === headSha && retarget.baseRef === baseRef;
  const takeBack = () =>
    takeBackOutdatedApprovals(
      {
        clients,
        links: { headSha, pullRequest, repository, serverUrl },
        reportProblem,
        repositoryPath,
      },
      reviews,
      { isBaseChanged },
    );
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
    }).catch(async (error: unknown) => {
      await takeBack();
      throw error;
    });
  return reviewPostMessages.outdatedApprovals(await takeBack());
}
