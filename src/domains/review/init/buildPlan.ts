import { posix } from "node:path";

import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import { readAgentSettings } from "~/core/review/agentSettings.js";
import { readAutoMerge, runsAfterMerge } from "~/core/review/autoMerge.js";
import {
  mergeTokenName,
  reviewSkillPath,
  reviewWorkflowPath,
} from "~/core/review/names.js";
import {
  agentFacts,
  type ReviewAgent,
  reviewAgents,
} from "~/core/review/setup/agents.js";
import {
  findWorkflowAgents,
  pickAgent,
} from "~/core/review/setup/pickAgent.js";
import {
  chooseVersions,
  planWorkflow,
} from "~/core/review/setup/planReviewFiles.js";
import { readKeptAgent } from "~/core/review/setup/planSkill.js";
import type { PullRequestFacts } from "~/core/review/setup/renderPullRequestBody.js";
import { readWorkflowMark } from "~/core/review/setup/workflowMarker.js";

import { findSignedInAgents } from "./findSignedInAgents.js";
import type { GitHubFacts } from "./github.js";
import { planSkillFile } from "./planSkillFile.js";
import { readOtherWorkflows } from "./readOtherWorkflows.js";
import type { Source } from "./sources.js";
import { InitFailure, type ToolDeps } from "./tools.js";

export type Asked = {
  agent: ReviewAgent | undefined;
  model: string | undefined;
};

export type Plan = {
  /** Only what has to change. Empty when everything is in place. */
  writes: { path: string; content: string }[];
  facts: PullRequestFacts;
  /** True when a workflow was there before, so this is an update. */
  isUpdate: boolean;
};

export async function buildPlan({
  asked,
  cliVersion,
  defaultBranch,
  deps,
  github,
  repository,
  source,
}: {
  asked: Asked;
  cliVersion: string;
  defaultBranch: string;
  deps: ToolDeps;
  github: GitHubFacts;
  repository: string;
  source: Source;
}): Promise<Plan> {
  const existing = await source.read(reviewWorkflowPath);
  const mark = existing === undefined ? undefined : readWorkflowMark(existing);
  const skill = await source.read(reviewSkillPath);
  const keptAgent = readKeptAgent({ inWorkflow: mark?.agent, skill });
  const otherWorkflows = await readOtherWorkflows(source);
  const isDecided = Boolean(asked.agent ?? keptAgent);
  const pick = pickAgent({
    asked: asked.agent,
    existing: keptAgent,
    secrets: github.secrets,
    signedIn: isDecided ? [] : await findSignedInAgents(deps),
    workflowUses: findWorkflowAgents(otherWorkflows),
  });
  const versions = chooseVersions({
    agent: pick.agent,
    askedModel: asked.model,
    cliVersion,
    defaultModel: agentFacts[pick.agent].defaultModel,
    existing,
  });
  const workflow = planWorkflow({
    choices: { ...versions, agent: pick.agent, defaultBranch },
    existing,
  });
  if (workflow.type === "foreign")
    throw new InitFailure(reviewInitMessages.foreignWorkflow);
  if (workflow.type === "edited" && (asked.agent || asked.model))
    throw new InitFailure(reviewInitMessages.settingsNotApplied);

  const writes =
    "content" in workflow
      ? [{ content: workflow.content, path: reviewWorkflowPath }]
      : [];
  const planned = await planSkillFile({
    agent: pick.agent,
    asked,
    model: versions.model,
    skill,
    source,
  });
  writes.push(...planned.writes);
  const chosen = readAgentSettings({
    fallback: { agent: pick.agent, model: versions.model },
    skill: planned.text,
  });
  // What the file that will be there reads, whoever wrote it.
  const text = "content" in workflow ? workflow.content : (existing ?? "");
  const secretsOfOthers = reviewAgents
    .filter((agent) => agent !== pick.agent)
    .map((agent) => agentFacts[agent].secret);
  const notNeeded = ["GITHUB_TOKEN", mergeTokenName, ...secretsOfOthers];
  const read = new Set(
    [...text.matchAll(/\bsecrets\.(\w+)/g)].flatMap(([, name]) =>
      name && !notNeeded.includes(name) ? [name] : [],
    ),
  );
  return {
    facts: {
      ...github,
      ...versions,
      agent: pick.agent,
      agentWhy: pick.why,
      areas: planned.areas,
      autoMerge: readAutoMerge(planned.text),
      defaultBranch,
      hasMergeToken: github.secrets.has(mergeTokenName),
      isSkillUpdated: planned.isSkillUpdated,
      isWorkflowKept: workflow.type === "edited",
      missingSecrets: [...read].filter((name) => !github.secrets.has(name)),
      model: chosen.type === "ok" ? chosen.settings.model : versions.model,
      repository,
      workflowsAfterMerge: otherWorkflows
        .filter(({ text: workflowText }) => runsAfterMerge(workflowText))
        .map(({ path }) => posix.basename(path)),
    },
    isUpdate: existing !== undefined,
    writes,
  };
}
