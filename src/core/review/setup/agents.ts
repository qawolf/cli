export const reviewAgents = ["codex", "claude", "cursor", "custom"] as const;

export type ReviewAgent = (typeof reviewAgents)[number];

type AgentFacts = {
  /** How a person knows it. */
  label: string;
  /** The repository secret that holds its key. */
  secret: string;
  defaultModel: string;
};

export const agentFacts: Record<ReviewAgent, AgentFacts> = {
  codex: {
    defaultModel: "gpt-6.2-sol",
    label: "Codex",
    secret: "OPENAI_API_KEY",
  },
  claude: {
    defaultModel: "sonnet",
    label: "Claude Code",
    secret: "ANTHROPIC_API_KEY",
  },
  cursor: {
    defaultModel: "auto",
    label: "Cursor",
    secret: "CURSOR_API_KEY",
  },
  custom: {
    defaultModel: "default",
    label: "Your own command",
    secret: "AGENT_API_KEY",
  },
};

export function isReviewAgent(name: string): name is ReviewAgent {
  return (reviewAgents as readonly string[]).includes(name);
}

/** A model name goes into the workflow file, so it can hold nothing YAML or a shell would read. */
export function isModelName(name: string): boolean {
  return /^[A-Za-z0-9]([A-Za-z0-9._:/-]{0,98}[A-Za-z0-9])?$/.test(name);
}

export const isEnvironmentName = (name: string): boolean =>
  /^[A-Za-z][A-Za-z0-9._-]{0,99}$/.test(name);
