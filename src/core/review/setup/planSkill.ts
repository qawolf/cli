import {
  readSkillSetting,
  replaceSkillSetting,
} from "~/core/review/skillSetting.js";

import { isReviewAgent, type ReviewAgent } from "./agents.js";
import { whenAgentIs } from "./agentSteps/types.js";

export type AskedSettings = {
  agent?: ReviewAgent | undefined;
  environment?: string | undefined;
  model?: string | undefined;
  reasoning?: string | undefined;
};

const isAsked = ({ agent, model, reasoning }: AskedSettings) =>
  agent !== undefined || model !== undefined || reasoning !== undefined;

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
  asked: AskedSettings;
  model: string;
  skill: string;
}): string {
  if (agent === "custom" || !isAsked(asked)) return skill;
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
  const newReasoning = asked.reasoning ?? (isSwitched ? "default" : undefined);
  return newReasoning === undefined
    ? withModel
    : replaceSkillSetting({
        name: "reasoning",
        skill: withModel,
        value: newReasoning,
      });
}

export function appliesAskedSettings({
  agent,
  asked,
  skill,
  workflow,
}: {
  agent: ReviewAgent;
  asked: AskedSettings;
  skill: string;
  workflow: string;
}): boolean {
  const { environment } = asked;
  const isInEnvironment =
    environment === undefined || workflow.includes(`name: ${environment}\n`);
  if (!isAsked(asked)) return isInEnvironment;
  return (
    isInEnvironment &&
    workflow.includes(whenAgentIs(agent)) &&
    readSkillSetting(skill, "agent").toLowerCase() === agent &&
    (asked.model === undefined ||
      readSkillSetting(skill, "model") === asked.model) &&
    (asked.reasoning === undefined ||
      readSkillSetting(skill, "reasoning") === asked.reasoning)
  );
}
