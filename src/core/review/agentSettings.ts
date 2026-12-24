import {
  agentFacts,
  isModelName,
  isReviewAgent,
  type ReviewAgent,
} from "./setup/agents.js";
import { readSkillSetting, type SkillSetting } from "./skillSetting.js";

export type AgentSettings = {
  agent: ReviewAgent;
  model: string;
  reasoning: string;
};

export type AgentSettingsProblem =
  | "customNeedsWorkflow"
  | "cursorReasoning"
  | "unknownAgent"
  | "unusableModel"
  | "unusableReasoning";

export const isReasoningLevel = (level: string): boolean =>
  /^[a-z]{0,20}$/.test(level);

export function readAgentSettings({
  fallback,
  skill,
}: {
  fallback: Pick<AgentSettings, "agent" | "model">;
  skill: string;
}):
  | { settings: AgentSettings; type: "ok" }
  | { problem: AgentSettingsProblem; type: "unusable"; value: string } {
  if (fallback.agent === "custom")
    return { settings: { ...fallback, reasoning: "" }, type: "ok" };
  const read = (name: SkillSetting) => {
    const value = readSkillSetting(skill, name);
    return value.toLowerCase() === "default" ? "" : value;
  };
  const agent = read("agent").toLowerCase() || fallback.agent;
  if (!isReviewAgent(agent))
    return { problem: "unknownAgent", type: "unusable", value: agent };
  if (agent === "custom")
    return { problem: "customNeedsWorkflow", type: "unusable", value: agent };

  const model =
    read("model") ||
    (agent === fallback.agent
      ? fallback.model
      : agentFacts[agent].defaultModel);
  if (!isModelName(model))
    return { problem: "unusableModel", type: "unusable", value: model };

  const reasoning = read("reasoning").toLowerCase();
  if (!isReasoningLevel(reasoning))
    return { problem: "unusableReasoning", type: "unusable", value: reasoning };
  if (agent === "cursor" && reasoning !== "")
    return { problem: "cursorReasoning", type: "unusable", value: reasoning };
  return { settings: { agent, model, reasoning }, type: "ok" };
}
