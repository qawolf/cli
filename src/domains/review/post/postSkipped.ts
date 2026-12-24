import { reviewPostMessages } from "~/core/messages/reviewPost.js";

import { postCheck } from "./postCheck.js";
import { readSkip } from "./readSkip.js";
import type { PostContext, ReviewInputs } from "./types.js";

export type SkippedOutcome = { heading: string; type: "skipped"; url: string };

export async function postSkipped(
  { clients, links, mergeBase, repositoryPath }: PostContext,
  { pullRequest }: ReviewInputs,
): Promise<SkippedOutcome | undefined> {
  const { headSha, repository, serverUrl } = links;
  const { isSkipped, skillPath } = await readSkip(clients, {
    pullRequest,
    repository,
  });
  if (!isSkipped) return undefined;
  const text = reviewPostMessages.skippedCheck;
  const url = `${serverUrl}/${repository}/blob/HEAD/${skillPath}`;
  await postCheck({
    clients,
    commit: headSha,
    conclusion: "skipped",
    mergeBase,
    pullRequest: links.pullRequest,
    repositoryPath,
    text,
    url,
    what: "Change what is skipped",
  });
  return { heading: text, type: "skipped", url };
}
