import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { reviewApps } from "~/core/review/names.js";
import { startReview } from "~/domains/review/fix/startReview.js";
import { readMergeBase } from "~/domains/review/pullRequest/readMergeBase.js";
import { readPullRequest } from "~/domains/review/pullRequest/readPullRequest.js";
import type { GitHubClient } from "~/shell/github/types.js";

import { findCheck, postCheck } from "./postCheck.js";
import { readSkip } from "./readSkip.js";
import { PostingError, required } from "./required.js";
import type { Clients } from "./types.js";

const query = `query ($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) { mergeQueueEntry { headCommit { oid } } }
  }
}`;
const entrySchema = z.object({
  repository: z.object({
    pullRequest: z.object({
      mergeQueueEntry: z
        .object({ headCommit: z.object({ oid: z.string() }).nullish() })
        .nullish(),
    }),
  }),
});

/** Whether GitHub itself says that this is the pull request's commit in the queue. */
async function isInQueue(
  github: GitHubClient,
  {
    pullRequest,
    queueCommit,
    repository,
  }: { pullRequest: number; queueCommit: string; repository: string },
): Promise<boolean> {
  const [owner, name] = repository.split("/");
  const answer = await github.graphql(entrySchema, query, {
    name,
    number: pullRequest,
    owner,
  });
  return (
    answer.type === "ok" &&
    answer.data.repository.pullRequest.mergeQueueEntry?.headCommit?.oid ===
      queueCommit
  );
}

function withoutTheApp({ stopWaiting, workflow }: Clients): Clients {
  if (workflow === undefined)
    throw new PostingError(reviewPostMessages.notInQueueRefused);
  return {
    approvers: [],
    posting: workflow,
    postsAs: "github-actions",
    stopWaiting,
    workflow,
  };
}

/**
 * The queue tests a commit of its own, so the pull request's result is repeated
 * on it. Anyone who can push can start this with any commit, so the app's check
 * goes only on a commit that GitHub shows in the queue for this pull request.
 */
export async function postMergeQueue({
  clients,
  log,
  pullRequest,
  queueCommit,
  reportProblem,
  repository,
  serverUrl,
}: {
  clients: Clients;
  log: (line: string) => void;
  pullRequest: number;
  queueCommit: string;
  reportProblem: (problem: string) => void;
  repository: string;
  serverUrl: string;
}): Promise<string> {
  const repositoryPath = `/repos/${repository}`;
  const client = clients.posting;
  const found = required(
    await readPullRequest({ github: client, number: pullRequest, repository }),
    "show the pull request",
  );
  if (!found.hasHeadInThisRepository)
    throw new PostingError(reviewPostMessages.fromFork);
  const reader = clients.workflow ?? client;
  const isQueued = await isInQueue(reader, {
    pullRequest,
    queueCommit,
    repository,
  });
  const postAs = isQueued ? clients : withoutTheApp(clients);
  if (!isQueued) log(reviewPostMessages.notInQueue);
  const mergeBase = required(
    await readMergeBase({ github: reader, repository }, found),
    "compare the branches",
  );

  const read = (postedBy: readonly Clients["postsAs"][]) =>
    findCheck({
      client,
      commit: found.headSha,
      mergeBase,
      postedBy,
      pullRequest,
      repositoryPath,
    });
  // An app's own check wins: any workflow can post as github-actions.
  const appCheck = await read(reviewApps);
  const posted =
    appCheck ??
    (postAs.postsAs === "github-actions"
      ? await read(["github-actions"])
      : undefined);
  const isOldSkip =
    posted?.conclusion === "skipped" &&
    !(await readSkip(clients, { pullRequest: found, repository })).isSkipped;
  const check = isOldSkip ? undefined : posted;
  const passed =
    check?.conclusion === "success" ||
    check?.conclusion === "neutral" ||
    check?.conclusion === "skipped";
  const started =
    check === undefined && isQueued
      ? await startReview({ github: reader, pullRequest, repository })
      : undefined;
  if (started?.type === "failed")
    reportProblem(reviewPostMessages.reviewNotStarted(pullRequest, started));
  await postCheck({
    clients: postAs,
    commit: queueCommit,
    conclusion: passed ? "success" : "failure",
    pullRequest,
    repositoryPath,
    text: reviewPostMessages.queueCheck({
      isReviewStarted: started?.type === "ok",
      passed,
    }),
    url: check?.details_url ?? `${serverUrl}/${repository}/pull/${pullRequest}`,
  });
  return reviewPostMessages.mergeQueue(passed);
}
