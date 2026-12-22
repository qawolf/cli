import { agentFacts, type ReviewAgent } from "./agents.js";

export type AgentPick = {
  agent: ReviewAgent;
  /** One sentence for the pull request's table. */
  why: string;
};

export type AgentSignals = {
  asked: ReviewAgent | undefined;
  /** What the workflow `init` wrote earlier uses. */
  existing: ReviewAgent | undefined;
  workflowUses: readonly { agent: ReviewAgent; path: string }[];
  secrets: ReadonlySet<string>;
  signedIn: readonly ReviewAgent[];
};

/** Codex first, so it wins when a repository points to more than one. */
const byPreference: readonly ReviewAgent[] = ["codex", "claude", "cursor"];

export function pickAgent({
  asked,
  existing,
  secrets,
  signedIn,
  workflowUses,
}: AgentSignals): AgentPick {
  if (asked) return { agent: asked, why: "You asked for it." };
  if (existing)
    return { agent: existing, why: "The review is already set up with it." };
  const hasSecret = (agent: ReviewAgent) =>
    secrets.has(agentFacts[agent].secret);
  const used = byPreference.flatMap(
    (agent) => workflowUses.find((use) => use.agent === agent) ?? [],
  );
  const use = used.find((found) => hasSecret(found.agent)) ?? used[0];
  if (use) return { agent: use.agent, why: `\`${use.path}\` already uses it.` };
  const keyed = byPreference.find(hasSecret);
  if (keyed)
    return {
      agent: keyed,
      why: `The repository has the \`${agentFacts[keyed].secret}\` secret.`,
    };
  const local = byPreference.find((agent) => signedIn.includes(agent));
  if (local)
    return {
      agent: local,
      why: `It is signed in on the machine that ran \`init\`.`,
    };
  return { agent: "codex", why: "Nothing pointed to another agent." };
}

const agentUses: [ReviewAgent, RegExp][] = [
  ["codex", /openai\/codex-action|@openai\/codex\b|\bcodex exec\b/],
  [
    "claude",
    /anthropics\/claude-code(-base)?-action|@anthropic-ai\/claude-code\b/,
  ],
  ["cursor", /\bcursor-agent\b|cursor\.com\/install/],
];

/** Which agents the repository's own workflows run. */
export function findWorkflowAgents(
  workflows: readonly { path: string; text: string }[],
): { agent: ReviewAgent; path: string }[] {
  return workflows.flatMap(({ path, text }) =>
    agentUses.flatMap(([agent, use]) =>
      use.test(text) ? [{ agent, path }] : [],
    ),
  );
}
