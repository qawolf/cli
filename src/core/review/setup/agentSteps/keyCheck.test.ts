import { describe, expect, it } from "bun:test";

import { renderKeyCheck } from "./keyCheck.js";

const wrongKey = {
  claude: `echo '{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}'`,
  codex: `echo '{"error":{"message":"Incorrect API key provided","code":"invalid_api_key"}}'`,
};
const models = `echo '{"object":"list","data":[]}'`;

function runCheck({
  agent,
  answer,
  key,
}: {
  agent: "claude" | "codex" | "cursor";
  answer: string;
  key: string;
}) {
  const script = [
    "output=$(mktemp) || exit 1",
    `trap 'rm -f "$output"' EXIT`,
    'export GITHUB_OUTPUT="$output"',
    `curl() { sent=$(cat); ${answer}; }`,
    `(\n${renderKeyCheck({ agent, variable: "KEY" })}\necho "the agent starts"\n)`,
    'cat "$output"',
  ].join("\n");
  const { stdout } = Bun.spawnSync(["bash", "-c", script], {
    env: { KEY: key, PATH: process.env["PATH"] },
  });
  return stdout.toString().trim().split("\n");
}

describe("the check of the agent's key", () => {
  it.each([
    ["codex", "OPENAI_API_KEY"],
    ["claude", "ANTHROPIC_API_KEY"],
    ["cursor", "CURSOR_API_KEY"],
  ] as const)("stops %s when it has no key", (agent, secret) => {
    expect(runCheck({ agent, answer: models, key: "" })).toEqual([
      `::error::Add the ${secret} secret to this repository.`,
      `key-problem=missing:${secret}`,
    ]);
  });

  it.each([
    ["codex", "OPENAI_API_KEY"],
    ["claude", "ANTHROPIC_API_KEY"],
  ] as const)("stops %s when its key is refused", (agent, secret) => {
    expect(runCheck({ agent, answer: wrongKey[agent], key: "old" })).toEqual([
      `::error::The key in the ${secret} secret was refused. Set a new one.`,
      `key-problem=refused:${secret}`,
    ]);
  });

  it.each([
    ["a good key", models],
    [
      "a key that may not list models",
      `echo '{"error":{"message":"Missing scopes: api.model.read","code":null}}'`,
    ],
    ["a service that is down", "echo 'upstream connect error'"],
    ["no connection", "return 7"],
  ])("starts the agent with %s", (_, answer) => {
    expect(runCheck({ agent: "codex", answer, key: "good" })).toEqual([
      "the agent starts",
    ]);
  });

  it("sends the key on standard input, where no other process can read it", () => {
    const answer = `case "$sent, not $*" in *good*good*) ${wrongKey.codex} ;; *good*) ${models} ;; *) ${wrongKey.codex} ;; esac`;
    expect(runCheck({ agent: "codex", answer, key: "good" })).toEqual([
      "the agent starts",
    ]);
  });
});
