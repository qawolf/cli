import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";

import { findMergeObstacle } from "./findMergeObstacle.js";
import { readMerging } from "./readMerging.js";
import type { PostContext, ReviewInputs } from "./types.js";

const turnOnMutation = `mutation ($id: ID!, $head: GitObjectID!, $method: PullRequestMergeMethod!) {
  enablePullRequestAutoMerge(input: { pullRequestId: $id, expectedHeadOid: $head, mergeMethod: $method }) { clientMutationId }
}`;
const turnOffMutation = `mutation ($id: ID!) {
  disablePullRequestAutoMerge(input: { pullRequestId: $id }) { clientMutationId }
}`;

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
  const isOurs =
    before !== undefined && autoMergeRequest?.enabledBy?.login === before;
  if (autoMergeRequest && !isOurs) return undefined;
  const obstacle = isReady
    ? await findMergeObstacle(github, context, {
        branch,
        merging,
        needsPerson,
      })
    : undefined;
  if (obstacle !== undefined) log(obstacle);
  const mayMerge = isReady && obstacle === undefined;
  if (isOurs) {
    if (mayMerge) return before;
    const off = await github.graphql(z.unknown(), turnOffMutation, { id });
    if (off.type === "ok") return undefined;
    reportProblem(reviewPostMessages.autoMergeFailed(off.message));
    return before;
  }
  if (!mayMerge) return undefined;
  const on = await github.graphql(z.unknown(), turnOnMutation, {
    head: links.headSha,
    id,
    method: merging.viewerDefaultMergeMethod,
  });
  if (on.type === "failed") {
    log(reviewPostMessages.autoMergeRefused(on.message));
    return undefined;
  }
  const turnedOn = await readMerging(github, context);
  if (turnedOn.type === "ok")
    return turnedOn.data.pullRequest.autoMergeRequest?.enabledBy?.login;
  await github.graphql(z.unknown(), turnOffMutation, { id });
  reportProblem(reviewPostMessages.autoMergeFailed(turnedOn.message));
  return undefined;
}
