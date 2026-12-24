import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import { isReasoningLevel } from "~/core/review/agentSettings.js";
import {
  isEnvironmentName,
  isModelName,
  isReviewAgent,
  reviewAgents,
} from "~/core/review/setup/agents.js";

import type { Asked } from "./buildPlan.js";
import type { ReviewInitOptions } from "./index.js";
import { InitFailure } from "./tools.js";

export function readAsked({
  agent,
  environment,
  model,
  reasoning,
}: ReviewInitOptions): Asked {
  if (agent !== undefined && !isReviewAgent(agent))
    throw new InitFailure(reviewInitMessages.badAgent(agent, reviewAgents));
  if (model !== undefined && !isModelName(model))
    throw new InitFailure(reviewInitMessages.badModel(model));
  if (environment !== undefined && !isEnvironmentName(environment))
    throw new InitFailure(reviewInitMessages.badEnvironment(environment));
  if (reasoning === "" || !isReasoningLevel(reasoning ?? ""))
    throw new InitFailure(reviewInitMessages.badReasoning(reasoning ?? ""));
  return { agent, environment, model, reasoning };
}
