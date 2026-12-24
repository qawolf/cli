import { readAutoMerge } from "~/core/review/autoMerge.js";
import { chooseComments } from "~/core/review/comments.js";
import { readAutoFix } from "~/core/review/fix/autoFix.js";
import { reviewSkillPath } from "~/core/review/names.js";
import type { ReviewAgent } from "~/core/review/setup/agents.js";
import {
  findRiskAreas,
  type RiskArea,
} from "~/core/review/setup/findRiskAreas.js";
import { applyAskedSettings } from "~/core/review/setup/planSkill.js";
import { readRepositoryFacts } from "~/core/review/setup/readRepositoryFacts.js";
import type { PullRequestFacts } from "~/core/review/setup/renderPullRequestBody.js";
import { renderReviewSkill } from "~/core/review/setup/renderReviewSkill.js";

import type { Asked } from "./buildPlan.js";
import type { Source } from "./sources.js";

const readCodeowners = async (source: Source) =>
  (await source.read(".github/CODEOWNERS")) ??
  (await source.read("CODEOWNERS")) ??
  (await source.read("docs/CODEOWNERS"));

export const readChoices = (
  skill: string,
): Pick<PullRequestFacts, "autoFix" | "autoMerge" | "comments"> => ({
  autoFix: readAutoFix(skill),
  autoMerge: readAutoMerge(skill),
  comments: chooseComments(skill),
});

type SkillPlan = {
  areas: readonly RiskArea[] | undefined;
  isSkillUpdated: boolean;
  text: string;
  writes: { content: string; path: string }[];
};

export async function planSkillFile({
  agent,
  asked,
  model,
  releaseRules,
  skill,
  source,
}: {
  agent: ReviewAgent;
  asked: Asked;
  model: string;
  releaseRules: readonly string[];
  skill: string | undefined;
  source: Source;
}): Promise<SkillPlan> {
  const path = source.resolve(reviewSkillPath);
  if (skill !== undefined) {
    const text = applyAskedSettings({ agent, asked, model, skill });
    const isSkillUpdated = text !== skill;
    const writes = isSkillUpdated ? [{ content: text, path }] : [];
    return { areas: undefined, isSkillUpdated, text, writes };
  }
  const areas = findRiskAreas({
    codeowners: await readCodeowners(source),
    files: source.files,
  });
  const text = renderReviewSkill({
    agent,
    areas,
    facts: readRepositoryFacts(source.files),
    model,
    reasoning: asked.reasoning,
    skip: releaseRules,
  });
  return {
    areas,
    isSkillUpdated: false,
    text,
    writes: [{ content: text, path }],
  };
}
