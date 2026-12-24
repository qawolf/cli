import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { reviewSkillPath } from "~/core/review/names.js";
import { skipsReview } from "~/core/review/skipRules.js";
import { readReviewSkill } from "~/domains/review/pullRequest/readReviewSkill.js";

import { postCheck } from "./postCheck.js";
import { required } from "./required.js";
import type { PostContext, ReviewInputs } from "./types.js";

export type SkippedOutcome = { heading: string; type: "skipped"; url: string };

export async function postSkipped(
  { clients, links, mergeBase, repositoryPath }: PostContext,
  { pullRequest }: ReviewInputs,
): Promise<SkippedOutcome | undefined> {
  const { headSha, repository, serverUrl } = links;
  const skill = required(
    await readReviewSkill({
      github: clients.workflow ?? clients.posting,
      repository,
    }),
    "show the review skill",
  );
  if (!skipsReview(skill?.text ?? "", pullRequest)) return undefined;
  const text = reviewPostMessages.skippedCheck;
  const url = `${serverUrl}/${repository}/blob/HEAD/${skill?.path ?? reviewSkillPath}`;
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
