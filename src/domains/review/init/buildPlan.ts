import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import { readAgentSettings } from "~/core/review/agentSettings.js";
import { readAutoMerge } from "~/core/review/autoMerge.js";
import {
  mergeTokenName,
  reviewSkillPath,
  reviewWorkflowPath,
} from "~/core/review/names.js";
import { agentFacts, type ReviewAgent } from "~/core/review/setup/agents.js";
import {
  findWorkflowAgents,
  pickAgent,
} from "~/core/review/setup/pickAgent.js";
import {
  chooseVersions,
  planWorkflow,
} from "~/core/review/setup/planReviewFiles.js";
import {
  appliesAskedSettings,
  readKeptAgent,
} from "~/core/review/setup/planSkill.js";
import type { PullRequestFacts } from "~/core/review/setup/renderPullRequestBody.js";
import { readWorkflowMark } from "~/core/review/setup/workflowMarker.js";

import { findSignedInAgents } from "./findSignedInAgents.js";
import type { GitHubFacts } from "./github.js";
import { planSkillFile } from "./planSkillFile.js";
import { readKeyFacts } from "./readKeyFacts.js";
import {
  namesOfThoseAfterMerge,
  readOtherWorkflows,
} from "./readOtherWorkflows.js";
import type { Source } from "./sources.js";
import { InitFailure, type ToolDeps } from "./tools.js";

export type Asked = {
  agent: ReviewAgent | undefined;
  environment: string | undefined;
  model: string | undefined;
  reasoning: string | undefined;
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
    askedEnvironment: asked.environment,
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

  const planned = await planSkillFile({
    agent: pick.agent,
    asked,
    model: versions.model,
    releaseRules: github.releaseRules,
    skill,
    source,
  });
  const isApplied = appliesAskedSettings({
    agent: pick.agent,
    asked,
    skill: planned.text,
    workflow: existing ?? "",
  });
  if (workflow.type === "edited" && !isApplied)
    throw new InitFailure(reviewInitMessages.settingsNotApplied);
  const chosen = readAgentSettings({
    fallback: { agent: pick.agent, model: versions.model },
    skill: planned.text,
  });
  if (chosen.type === "unusable")
    throw new InitFailure(reviewInitMessages.badSetting(chosen));
  // What the file that will be there reads, whoever wrote it.
  const text = "content" in workflow ? workflow.content : (existing ?? "");
  const writes = [
    ...(text === existing ? [] : [{ content: text, path: reviewWorkflowPath }]),
    ...planned.writes,
  ];
  return {
    facts: {
      ...github,
      ...versions,
      ...(await readKeyFacts(deps, {
        agent: pick.agent,
        environment: versions.environment,
        repository,
        secrets: github.secrets,
        workflow: text,
      })),
      agent: pick.agent,
      agentWhy: pick.why,
      areas: planned.areas,
      autoMerge: readAutoMerge(planned.text),
      defaultBranch,
      hasMergeToken: github.secrets.has(mergeTokenName),
      isSkillUpdated: planned.isSkillUpdated,
      isWorkflowKept: workflow.type === "edited",
      model: chosen.settings.model,
      repository,
      workflowsAfterMerge: namesOfThoseAfterMerge(otherWorkflows),
    },
    isUpdate: existing !== undefined,
    writes,
  };
}
