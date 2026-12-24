import type { Comments } from "~/core/review/comments.js";

import { agentFacts, type ReviewAgent } from "./agents.js";
import type { PullRequestFacts } from "./renderPullRequestBody.js";

const agentLimits: Record<ReviewAgent, string> = {
  claude: "Reads, and writes only its result. It can't post to GitHub.",
  codex:
    "Reads, and writes only its result. Its commands have no network and no key.",
  cursor:
    "It runs commands with no sandbox, so text in a pull request could talk it into misusing its own key. Codex and Claude Code are held tighter.",
  custom: "Whatever your command allows. It gets no GitHub token.",
};

const commentCells: Record<Comments, [string, string]> = {
  all: [
    "Real bugs and nitpicks",
    "A nitpick never blocks a merge. For real bugs only, set `comments` to `bugs` in the review skill.",
  ],
  blocking: [
    "Only what has to be fixed before the merge",
    "For smaller bugs too, set `comments` to `bugs` in the review skill. `all` adds nitpicks.",
  ],
  bugs: [
    "Real bugs, big or small",
    "For nitpicks too, set `comments` to `all` in the review skill. `blocking` keeps only what has to be fixed before the merge.",
  ],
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
  canAppApprove,
}: PullRequestFacts): [string, string] {
  if (!approve)
    return ["Never approves", "A person approves every pull request."];
  const needs = canAppApprove
    ? " The QA Wolf Code app approves, so an owner has to have accepted its write access to code."
    : " Until this repository has the QA Wolf Code app or lets GitHub Actions approve, a person approves the Fast lane too.";
  return [
    "Approves Fast lane pull requests",
    `Only with nothing blocking, and a new commit takes the approval back until it is reviewed. Slow lane ones wait for a person.${canActionsApprove ? "" : needs}`,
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

function fixCells({ autoFix }: PullRequestFacts): [string, string] {
  if (autoFix === "off")
    return [
      "Only when someone asks",
      "Someone who can push can reply to a finding to ask for its fix. Set `auto-fix` to `fast` in the review skill, and blocking findings in Fast lane pull requests are fixed without being asked.",
    ];
  if (autoFix === "all")
    return [
      "Both lanes",
      "It fixes blocking findings without being asked. For the Fast lane only, set `auto-fix` to `fast` in the review skill. `off` waits until someone asks.",
    ];
  return [
    "Fast lane pull requests",
    "It fixes blocking findings there without being asked. For the Slow lane too, set `auto-fix` to `all` in the review skill. `off` waits until someone asks.",
  ];
}

export function choiceRows(facts: PullRequestFacts): Row[] {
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
    ["Comments", ...commentCells[facts.comments]],
    ["Approvals", ...approvalCells(facts)],
    ["Merging", ...mergingCells(facts)],
    ["Fixes", ...fixCells(facts)],
    [
      "CLI",
      `\`@qawolf/cli\` ${facts.cliVersion}`,
      "Pinned, so the review changes only when you change it.",
    ],
    skillRow(facts),
  ];
}
