import {
  readSkillSetting,
  replaceSkillSetting,
} from "~/core/review/skillSetting.js";

import { isReviewAgent, type ReviewAgent } from "./agents.js";

export function readKeptAgent({
  inWorkflow,
  skill,
}: {
  inWorkflow: ReviewAgent | undefined;
  skill: string | undefined;
}): ReviewAgent | undefined {
  const inSkill = readSkillSetting(skill ?? "", "agent").toLowerCase();
  if (inWorkflow === "custom" || inSkill === "custom") return inWorkflow;
  return isReviewAgent(inSkill) ? inSkill : inWorkflow;
}

export function applyAskedSettings({
  agent,
  asked,
  model,
  skill,
}: {
  agent: ReviewAgent;
  asked: { agent: ReviewAgent | undefined; model: string | undefined };
  model: string;
  skill: string;
}): string {
  const isAsked = asked.agent !== undefined || asked.model !== undefined;
  if (agent === "custom" || !isAsked) return skill;
  if (readSkillSetting(skill, "agent").toLowerCase() === agent)
    return asked.model === undefined
      ? skill
      : replaceSkillSetting({ name: "model", skill, value: asked.model });
  const withAgent = replaceSkillSetting({ name: "agent", skill, value: agent });
  const withModel = replaceSkillSetting({
    name: "model",
    skill: withAgent,
    value: model,
  });
  return replaceSkillSetting({
    name: "reasoning",
    skill: withModel,
    value: "default",
  });
}
