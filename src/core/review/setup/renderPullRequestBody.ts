import type { AutoMerge } from "~/core/review/autoMerge.js";
import type { Comments } from "~/core/review/comments.js";
import type { AutoFix } from "~/core/review/fix/autoFix.js";

import type { ReviewApp } from "~/core/review/names.js";

import type { ReviewAgent } from "./agents.js";
import { choiceRows } from "./choiceRows.js";
import type { RiskArea } from "./findRiskAreas.js";
import { renderStepsLeft } from "./renderStepsLeft.js";

export type PullRequestFacts = {
  repository: string;
  defaultBranch: string;
  agent: ReviewAgent;
  agentWhy: string;
  /** True when a person's edits kept the workflow as it was. */
  isWorkflowKept: boolean;
  model: string;
  cliVersion: string;
  approve: boolean;
  /** Undefined when the review skill was there already. */
  areas: readonly RiskArea[] | undefined;
  /** Secrets the workflow reads that the repository doesn't have. */
  missingSecrets: readonly string[];
  /** False when the repository's secrets could not be listed. */
  isSecretListRead: boolean;
  app: ReviewApp | undefined;
  environment?: string | undefined;
  isEnvironmentThere: boolean;
  canActionsApprove: boolean;
  canAppApprove: boolean;
  isCheckRequired: boolean;
  autoFix: AutoFix | "unknown";
  autoMerge: AutoMerge | "unknown";
  comments: Comments;
  hasMergeToken: boolean;
  isAutoMergeAllowed: boolean;
  isSkillUpdated: boolean;
  workflowsAfterMerge: readonly string[];
  /** Undefined when GitHub was not asked. */
  isPublic: boolean | undefined;
};

export function renderPullRequestBody(facts: PullRequestFacts): string {
  const rows = choiceRows(facts).map(
    (row) =>
      `| ${row.map((cell) => cell.replaceAll("|", "\\|")).join(" | ")} |`,
  );
  const steps = renderStepsLeft(facts, { isMerged: false }).map(
    (step, index) => `${String(index + 1)}. ${step}`,
  );
  return `This reviews each pull request with your own agent and key, in this repository's GitHub Actions. No QA Wolf account is needed.

| What | Chosen | Why |
| --- | --- | --- |
${rows.join("\n")}

## What only you can do

${steps.join("\n")}
`;
}
