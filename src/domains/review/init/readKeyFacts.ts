import { mergeTokenName } from "~/core/review/names.js";
import type { PullRequestFacts } from "~/core/review/setup/renderPullRequestBody.js";
import {
  agentFacts,
  reviewAgents,
  type ReviewAgent,
} from "~/core/review/setup/agents.js";

import { readEnvironment } from "./readEnvironment.js";
import type { ToolDeps } from "./tools.js";

function findMissingSecrets({
  agent,
  secrets,
  workflow,
}: {
  agent: ReviewAgent;
  secrets: ReadonlySet<string>;
  workflow: string;
}): string[] {
  const secretsOfOthers = reviewAgents
    .filter((other) => other !== agent)
    .map((other) => agentFacts[other].secret);
  const notNeeded = ["GITHUB_TOKEN", mergeTokenName, ...secretsOfOthers];
  const read = new Set(
    [...workflow.matchAll(/\bsecrets\.(\w+)/g)].flatMap(([, name]) =>
      name && !notNeeded.includes(name) ? [name] : [],
    ),
  );
  return [...read].filter((name) => !secrets.has(name));
}

export async function readKeyFacts(
  deps: ToolDeps,
  {
    agent,
    environment,
    repository,
    secrets,
    workflow,
  }: {
    agent: ReviewAgent;
    environment: string | undefined;
    repository: string;
    secrets: ReadonlySet<string>;
    workflow: string;
  },
): Promise<Pick<PullRequestFacts, "isEnvironmentThere" | "missingSecrets">> {
  const inEnvironment =
    environment === undefined
      ? undefined
      : await readEnvironment(deps, { name: environment, repository });
  return {
    isEnvironmentThere: inEnvironment?.isThere ?? true,
    missingSecrets: findMissingSecrets({
      agent,
      secrets: inEnvironment ? new Set(inEnvironment.secrets) : secrets,
      workflow,
    }),
  };
}
