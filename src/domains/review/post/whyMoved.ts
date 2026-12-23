import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { shortCommit } from "~/core/review/render/links.js";
import { readMergeBase } from "~/domains/review/pullRequest/readMergeBase.js";
import type { PullRequest } from "~/domains/review/pullRequest/types.js";

import { required } from "./required.js";
import type { Clients } from "./types.js";

export async function whyMoved({
  clients,
  headSha,
  mergeBase,
  pullRequest,
  repository,
}: {
  clients: Clients;
  headSha: string;
  mergeBase: string | undefined;
  pullRequest: PullRequest;
  repository: string;
}): Promise<string | undefined> {
  if (pullRequest.headSha !== headSha)
    return reviewPostMessages.moved(shortCommit(pullRequest.headSha));
  if (mergeBase === undefined) return undefined;
  const github = clients.workflow ?? clients.posting;
  const current = required(
    await readMergeBase({ github, repository }, pullRequest),
    "compare the branches",
  );
  return current === mergeBase ? undefined : reviewPostMessages.baseMoved;
}
