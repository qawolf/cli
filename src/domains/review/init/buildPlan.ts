import { reviewInitMessages } from "~/core/messages/reviewInit.js";
import { reviewSkillPath, reviewWorkflowPath } from "~/core/review/names.js";
import { agentFacts, type ReviewAgent } from "~/core/review/setup/agents.js";
import { findRiskAreas } from "~/core/review/setup/findRiskAreas.js";
import {
  findWorkflowAgents,
  pickAgent,
} from "~/core/review/setup/pickAgent.js";
import {
  chooseVersions,
  planWorkflow,
} from "~/core/review/setup/planReviewFiles.js";
import { readRepositoryFacts } from "~/core/review/setup/readRepositoryFacts.js";
import type { PullRequestFacts } from "~/core/review/setup/renderPullRequestBody.js";
import { renderReviewSkill } from "~/core/review/setup/renderReviewSkill.js";
import { readWorkflowMark } from "~/core/review/setup/workflowMarker.js";

import { findSignedInAgents } from "./findSignedInAgents.js";
import type { GitHubFacts } from "./github.js";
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

async function readOtherWorkflows(source: Source) {
  const paths = source.files.filter(
    (path) =>
      /^\.github\/workflows\/[^/]+\.ya?ml$/.test(path) &&
      path !== reviewWorkflowPath,
  );
  return Promise.all(
    paths.map(async (path) => ({
      path,
      text: (await source.read(path)) ?? "",
    })),
  );
}

const readCodeowners = async (source: Source) =>
  (await source.read(".github/CODEOWNERS")) ??
  (await source.read("CODEOWNERS")) ??
  (await source.read("docs/CODEOWNERS"));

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
  const isDecided = Boolean(asked.agent ?? mark);
  const pick = pickAgent({
    asked: asked.agent,
    existing: mark?.agent,
    secrets: github.secrets,
    signedIn: isDecided ? [] : await findSignedInAgents(deps),
    workflowUses: findWorkflowAgents(await readOtherWorkflows(source)),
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
  let areas: PullRequestFacts["areas"];
  if ((await source.read(reviewSkillPath)) === undefined) {
    areas = findRiskAreas({
      codeowners: await readCodeowners(source),
      files: source.files,
    });
    writes.push({
      content: renderReviewSkill({
        areas,
        facts: readRepositoryFacts(source.files),
      }),
      path: source.resolve(reviewSkillPath),
    });
  }
  // What the file that will be there reads, whoever wrote it.
  const text = "content" in workflow ? workflow.content : (existing ?? "");
  const read = new Set(
    [...text.matchAll(/\bsecrets\.(\w+)/g)].flatMap(([, name]) =>
      name && name !== "GITHUB_TOKEN" ? [name] : [],
    ),
  );
  return {
    facts: {
      ...github,
      ...versions,
      agent: pick.agent,
      agentWhy: pick.why,
      areas,
      defaultBranch,
      isWorkflowKept: workflow.type === "edited",
      missingSecrets: [...read].filter((name) => !github.secrets.has(name)),
      repository,
    },
    isUpdate: existing !== undefined,
    writes,
  };
}
