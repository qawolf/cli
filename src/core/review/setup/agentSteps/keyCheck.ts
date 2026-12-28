import { type ReviewAgent, agentFacts } from "~/core/review/setup/agents.js";

type KeyedAgent = Exclude<ReviewAgent, "custom">;

const probes: Partial<
  Record<
    KeyedAgent,
    { header: string; options: string; refusal: string; url: string }
  >
> = {
  claude: {
    header: "x-api-key: ",
    options: ' -H "anthropic-version: 2023-06-01"',
    refusal: "authentication_error",
    url: "https://api.anthropic.com/v1/models",
  },
  codex: {
    header: "Authorization: Bearer ",
    options: "",
    refusal: "invalid_api_key",
    url: "https://api.openai.com/v1/models",
  },
};

export function renderKeyCheck({
  agent,
  variable,
}: {
  agent: KeyedAgent;
  variable: string;
}): string {
  const { secret } = agentFacts[agent];
  const probe = probes[agent];
  const lines = [
    "stop() {",
    `  echo "key-problem=$1:${secret}" >> "$GITHUB_OUTPUT"`,
    '  echo "::error::$2"',
    "  exit 1",
    "}",
    `[ -n "$${variable}" ] || stop missing "Add the ${secret} secret to this repository."`,
    ...(probe === undefined
      ? []
      : [
          `answer=$(curl -s --max-time 10${probe.options} -H @- ${probe.url} <<< "${probe.header}$${variable}") || true`,
          `[[ "$answer" != *${probe.refusal}* ]] || stop refused "The key in the ${secret} secret was refused. Set a new one."`,
        ]),
  ];
  return lines.map((line) => `          ${line}`).join("\n");
}

export const keyProblemOf = (agent: KeyedAgent) =>
  `steps.${agent}.outputs.key-problem`;
