import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";

import { findMergeObstacle } from "./findMergeObstacle.js";
import { autoMergeRequestSchema, readMerging } from "./readMerging.js";
import type { PostContext, ReviewInputs } from "./types.js";

const turnOnMutation = `mutation ($id: ID!, $head: GitObjectID!, $method: PullRequestMergeMethod!) {
  enablePullRequestAutoMerge(input: { pullRequestId: $id, expectedHeadOid: $head, mergeMethod: $method }) {
    pullRequest { autoMergeRequest { enabledBy { login } } }
  }
}`;
const turnOffMutation = `mutation ($id: ID!) {
  disablePullRequestAutoMerge(input: { pullRequestId: $id }) { clientMutationId }
}`;

const turnedOnSchema = z.object({
  enablePullRequestAutoMerge: z
    .object({
      pullRequest: z
        .object({ autoMergeRequest: autoMergeRequestSchema })
        .nullish(),
    })
    .nullish(),
});

export async function setAutoMerge(
  context: PostContext,
  { pullRequest: { baseRef: branch }, summary }: ReviewInputs,
  { isReady, needsPerson }: { isReady: boolean; needsPerson: boolean },
): Promise<string | undefined> {
  const { clients, links, log, reportProblem } = context;
  const before = summary?.state?.autoMergeBy;
  const github = clients.merge ?? clients.workflow;
  if (github === undefined || (!isReady && before === undefined))
    return undefined;
  const read = await readMerging(github, context);
  if (read.type === "failed") {
    reportProblem(reviewPostMessages.autoMergeFailed(read.message));
    return before;
  }
  const merging = read.data;
  const { autoMergeRequest, id } = merging.pullRequest;
  if (autoMergeRequest) {
    const isOurs =
      before !== undefined && autoMergeRequest.enabledBy?.login === before;
    if (!isOurs) return undefined;
    if (isReady) return before;
    const off = await github.graphql(z.unknown(), turnOffMutation, { id });
    if (off.type === "ok") return undefined;
    reportProblem(reviewPostMessages.autoMergeFailed(off.message));
    return before;
  }
  if (!isReady) return undefined;
  const obstacle = await findMergeObstacle(github, context, {
    branch,
    merging,
    needsPerson,
  });
  if (obstacle !== undefined) {
    log(obstacle);
    return undefined;
  }
  const on = await github.graphql(turnedOnSchema, turnOnMutation, {
    head: links.headSha,
    id,
    method: merging.viewerDefaultMergeMethod,
  });
  if (on.type === "ok")
    return on.data.enablePullRequestAutoMerge?.pullRequest?.autoMergeRequest
      ?.enabledBy?.login;
  log(reviewPostMessages.autoMergeRefused(on.message));
  return undefined;
}
