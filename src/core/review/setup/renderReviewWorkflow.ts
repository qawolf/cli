import { claudeSteps } from "./agentSteps/claude.js";
import { codexSteps } from "./agentSteps/codex.js";
import { cursorSteps } from "./agentSteps/cursor.js";
import { customSteps } from "./agentSteps/custom.js";
import type { AgentSteps } from "./agentSteps/types.js";
import { isModelName, type ReviewAgent } from "./agents.js";
import {
  renderPostJob,
  renderReviewJob,
  renderTakeBackJob,
} from "./renderJobs.js";
import { markWorkflow } from "./workflowMarker.js";
import { renderStartJob, reviewFilter, triggers } from "./workflowParts.js";

const stepsOfAgent: Record<ReviewAgent, (model: string) => AgentSteps> = {
  claude: claudeSteps,
  codex: codexSteps,
  cursor: cursorSteps,
  custom: customSteps,
};

export type WorkflowChoices = {
  agent: ReviewAgent;
  model: string;
  cliVersion: string;
  defaultBranch: string;
  /** False posts reviews that never approve. */
  approve: boolean;
};

/** The whole of `.github/workflows/qawolf-code-review.yml`. */
export function renderReviewWorkflow(choices: WorkflowChoices): string {
  const { agent, approve, cliVersion, defaultBranch, model } = choices;
  if (!isModelName(model)) throw new Error("That is not a model name.");
  const review = renderReviewJob({
    agent: stepsOfAgent[agent](model),
    cliVersion,
    defaultBranch,
    filter: reviewFilter,
  });
  const body = `# Reviews each pull request with your own agent. https://github.com/qawolf/cli
name: QA Wolf Code Review

${triggers}

permissions: {}

jobs:
${approve ? `${renderTakeBackJob(cliVersion)}\n\n` : ""}${review}

${renderPostJob({ approve, cliVersion })}

${renderStartJob(defaultBranch)}
`;
  return markWorkflow(body, { agent, approve, cliVersion, model });
}
