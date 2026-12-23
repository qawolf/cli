import type { AutoMerge } from "~/core/review/autoMerge.js";

import { agentFacts, type ReviewAgent } from "./agents.js";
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
  hasApp: boolean;
  canActionsApprove: boolean;
  isCheckRequired: boolean;
  autoMerge: AutoMerge | "unknown";
  hasMergeToken: boolean;
  isAutoMergeAllowed: boolean;
  isSkillUpdated: boolean;
  workflowsAfterMerge: readonly string[];
  /** Undefined when GitHub was not asked. */
  isPublic: boolean | undefined;
};

const agentLimits: Record<ReviewAgent, string> = {
  claude: "Reads, and writes only its result. It can't post to GitHub.",
  codex:
    "Reads, and writes only its result. Its commands have no network and no key.",
  cursor:
    "It runs commands with no sandbox, so text in a pull request could talk it into misusing its own key. Codex and Claude Code are held tighter.",
  custom: "Whatever your command allows. It gets no GitHub token.",
};

type Row = [string, string, string];

function skillRow({ areas, isSkillUpdated }: PullRequestFacts): Row {
  if (isSkillUpdated)
    return [
      "Review skill",
      "Yours",
      "Only its agent, model and reasoning changed.",
    ];
  if (areas === undefined)
    return ["Review skill", "Yours", "You have one, so it wasn't touched."];
  const paths = areas.flatMap((area) =>
    area.paths.map((path) => `\`${path}\``),
  );
  return [
    "Always Slow",
    paths.join(", ") || "Nothing added",
    "Folders that look risky here. Changes to workflows, `CODEOWNERS` and the review's own rules are always Slow.",
  ];
}

function approvalCells({
  approve,
  canActionsApprove,
}: PullRequestFacts): [string, string] {
  if (!approve)
    return ["Never approves", "A person approves every pull request."];
  const until = canActionsApprove
    ? ""
    : " Until this repository lets GitHub Actions approve, a person approves the Fast lane too.";
  return [
    "Approves Fast lane pull requests",
    `Only with nothing blocking, and a new commit takes the approval back until it is reviewed. Slow lane ones wait for a person.${until}`,
  ];
}

function mergingCells({ autoMerge }: PullRequestFacts): [string, string] {
  if (autoMerge === "all")
    return [
      "Both lanes merge by themselves",
      "Once every required check and approval is in. For the Fast lane only, set `auto-merge` to `fast` in the review skill. `off` leaves every merge to a person.",
    ];
  if (autoMerge === "fast")
    return [
      "Fast lane pull requests merge by themselves",
      "Once every required check and approval is in. For the Slow lane too, after a person approves, set `auto-merge` to `all` in the review skill. `off` leaves every merge to a person.",
    ];
  return [
    "A person merges",
    "Set `auto-merge` to `fast` in the review skill, and Fast lane pull requests merge by themselves. With `all`, the Slow lane does too, after a person approves.",
  ];
}

function choiceRows(facts: PullRequestFacts): Row[] {
  const { agent, model } = facts;
  const { label } = agentFacts[agent];
  if (facts.isWorkflowKept)
    return [
      ["Workflow", "Yours", "You've edited it, so it wasn't touched."],
      skillRow(facts),
    ];
  return [
    [
      "Agent",
      agent === "custom" ? label : `${label}, \`${model}\``,
      facts.agentWhy,
    ],
    [
      "What it can do",
      "The agent's job can't write to GitHub",
      `${agentLimits[agent]} A second job, with no agent and no key, posts the review and pushes fixes.`,
    ],
    ["Approvals", ...approvalCells(facts)],
    ["Merging", ...mergingCells(facts)],
    [
      "Fixes",
      "Fast lane pull requests",
      "It fixes blocking findings there without being asked. For the Slow lane too, set `auto-fix` to `all` in the review skill.",
    ],
    [
      "CLI",
      `\`@qawolf/cli\` ${facts.cliVersion}`,
      "Pinned, so the review changes only when you change it.",
    ],
    skillRow(facts),
  ];
}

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
