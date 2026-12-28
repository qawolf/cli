import { reviewSkillPath } from "~/core/review/names.js";

import { claudeSteps } from "./agentSteps/claude.js";
import { codexSteps } from "./agentSteps/codex.js";
import { cursorSteps } from "./agentSteps/cursor.js";
import { customSteps } from "./agentSteps/custom.js";
import type { AgentSteps } from "./agentSteps/types.js";
import { isEnvironmentName, isModelName, type ReviewAgent } from "./agents.js";
import { renderPostJob, renderReviewJob } from "./renderJobs.js";
import { renderReviewAgainJob } from "./renderReviewAgainJob.js";
import { renderTakeBackJob } from "./renderTakeBackJob.js";
import { markWorkflow } from "./workflowMarker.js";
import { renderStartJob, reviewFilter, triggers } from "./workflowParts.js";

const chosenInTheSkill: readonly AgentSteps[] = [
  codexSteps,
  claudeSteps,
  cursorSteps,
];

export type WorkflowChoices = {
  agent: ReviewAgent;
  model: string;
  cliVersion: string;
  defaultBranch: string;
  /** False posts reviews that never approve. */
  approve: boolean;
  environment?: string | undefined;
};

/** The whole of `.github/workflows/qawolf-code-review.yml`. */
export function renderReviewWorkflow(choices: WorkflowChoices): string {
  const { agent, approve, cliVersion, defaultBranch, environment, model } =
    choices;
  if (!isModelName(model)) throw new Error("That is not a model name.");
  if (environment !== undefined && !isEnvironmentName(environment))
    throw new Error("That is not an environment's name.");
  const review = renderReviewJob({
    agents: agent === "custom" ? [customSteps] : chosenInTheSkill,
    cliVersion,
    defaultBranch,
    environment,
    fallback: { agent, model },
    filter: reviewFilter,
  });
  const whereSettingsAre =
    agent === "custom"
      ? ""
      : `# The agent, its model and its reasoning are set at the top of ${reviewSkillPath}.\n`;
  const body = `# Reviews each pull request with your own agent. https://github.com/qawolf/cli
${whereSettingsAre}name: QA Wolf Code Review

${triggers}

permissions: {}

jobs:
${renderTakeBackJob({ approve, cliVersion })}

${review}

${renderPostJob({ approve, cliVersion })}

${renderStartJob(defaultBranch)}

${renderReviewAgainJob(cliVersion)}
`;
  return markWorkflow(body, { agent, approve, cliVersion, environment, model });
}
