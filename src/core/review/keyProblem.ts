import { agentFacts, reviewAgents } from "./setup/agents.js";

export function explainKeyProblem(
  output: string | undefined,
): string | undefined {
  const [type, name] = output?.split(":") ?? [];
  const secret = reviewAgents
    .map((agent) => agentFacts[agent].secret)
    .find((known) => known === name);
  if (secret === undefined) return undefined;
  if (type === "missing")
    return `The agent has no key. Add it as the secret \`${secret}\`.`;
  if (type === "refused")
    return `The agent’s key was refused. Put a new one in the secret \`${secret}\`.`;
  return undefined;
}
