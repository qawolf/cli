import { mergeTokenName } from "~/core/review/names.js";
import {
  agentFacts,
  reviewAgents,
  type ReviewAgent,
} from "~/core/review/setup/agents.js";

export function findMissingSecrets({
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
