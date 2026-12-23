import {
  readSkillSetting,
  replaceSkillSetting,
} from "~/core/review/skillSetting.js";

import { isReviewAgent, type ReviewAgent } from "./agents.js";
import { startsOnlyChosenAgent } from "./agentSteps/types.js";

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
  const inSkill = readSkillSetting(skill, "agent").toLowerCase();
  const isSwitched = asked.agent !== undefined && inSkill !== agent;
  const newModel = isSwitched ? model : asked.model;
  const withAgent =
    inSkill === agent
      ? skill
      : replaceSkillSetting({ name: "agent", skill, value: agent });
  const withModel =
    newModel === undefined
      ? withAgent
      : replaceSkillSetting({
          name: "model",
          skill: withAgent,
          value: newModel,
        });
  return isSwitched
    ? replaceSkillSetting({
        name: "reasoning",
        skill: withModel,
        value: "default",
      })
    : withModel;
}

export function appliesAskedSettings({
  agent,
  asked,
  skill,
  workflow,
}: {
  agent: ReviewAgent;
  asked: { agent: ReviewAgent | undefined; model: string | undefined };
  skill: string;
  workflow: string;
}): boolean {
  if (asked.agent === undefined && asked.model === undefined) return true;
  return (
    startsOnlyChosenAgent(workflow) &&
    readSkillSetting(skill, "agent").toLowerCase() === agent &&
    (asked.model === undefined ||
      readSkillSetting(skill, "model") === asked.model)
  );
}
