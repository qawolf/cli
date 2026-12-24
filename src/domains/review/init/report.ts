import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import { agentFacts } from "~/core/review/setup/agents.js";
import { renderStepsLeft } from "~/core/review/setup/renderStepsLeft.js";
import type { CommandContext } from "~/shell/commandContext.js";

import type { FinishedPlan } from "./finishSetup.js";
import type { PullRequestText } from "./openPullRequest.js";

export type Outcome = {
  status: "unchanged" | "written" | "opened" | "updated" | "pushed";
  /** What happened, in one or two lines. */
  message: string;
  url?: string;
  files?: string[];
  /** For whoever opens the pull request by hand. */
  pullRequest?: PullRequestText;
};

export function report(
  { ui }: CommandContext,
  { canFinish, facts, finished }: FinishedPlan,
  outcome: Outcome,
  /** True when the files are on the default branch already. */
  { isMerged }: { isMerged: boolean },
): void {
  const { agent, agentWhy, isWorkflowKept, model } = facts;
  const { label } = agentFacts[agent];
  const stepsLeft = renderStepsLeft(facts, { isMerged });
  const { message, pullRequest, ...data } = outcome;
  const lines = [
    message,
    ...(isWorkflowKept ? [reviewInitMessages.workflowKept] : []),
    ...(outcome.status === "unchanged" || isWorkflowKept
      ? []
      : [
          reviewInitMessages.chose(
            agent === "custom" ? label : `${label} (${model})`,
            agentWhy,
          ),
        ]),
    ...(pullRequest
      ? [
          reviewInitMessages.pullRequestText(
            pullRequest.title,
            pullRequest.body,
          ),
        ]
      : stepsLeft.length === 0
        ? []
        : [
            [
              reviewInitMessages.stepsLeft,
              ...stepsLeft.map((step, i) => `${String(i + 1)}. ${step}`),
            ].join("\n"),
          ]),
  ];
  ui.output(
    {
      ...data,
      agent,
      canFinish,
      finished,
      message,
      model,
      pullRequest,
      stepsLeft,
    },
    lines.join("\n\n"),
  );
}
