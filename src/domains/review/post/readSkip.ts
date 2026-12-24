import { reviewSkillPath } from "~/core/review/names.js";
import { skipsReview } from "~/core/review/skipRules.js";
import { readReviewSkill } from "~/domains/review/pullRequest/readReviewSkill.js";

import { required } from "./required.js";
import type { Clients } from "./types.js";

export async function readSkip(
  { posting, workflow }: Clients,
  {
    pullRequest,
    repository,
  }: { pullRequest: Parameters<typeof skipsReview>[1]; repository: string },
): Promise<{ isSkipped: boolean; skillPath: string }> {
  const skill = required(
    await readReviewSkill({ github: workflow ?? posting, repository }),
    "show the review skill",
  );
  return {
    isSkipped: skipsReview(skill?.text ?? "", pullRequest),
    skillPath: skill?.path ?? reviewSkillPath,
  };
}
