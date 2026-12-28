import { describe, expect, it } from "bun:test";

import { renderKeyCheck } from "./keyCheck.js";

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
    "output=$(mktemp)",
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
    expect(runCheck({ agent, answer: "echo 200", key: "" })).toEqual([
      `::error::Add the ${secret} secret to this repository.`,
      `key-problem=missing:${secret}`,
    ]);
  });

  it.each([
    ["codex", "OPENAI_API_KEY"],
    ["claude", "ANTHROPIC_API_KEY"],
  ] as const)("stops %s when its key is refused", (agent, secret) => {
    expect(runCheck({ agent, answer: "echo 401", key: "old" })).toEqual([
      `::error::The key in the ${secret} secret was refused. Set a new one.`,
      `key-problem=refused:${secret}`,
    ]);
  });

  it.each([
    ["a good key", "echo 200"],
    ["a key that may not list models", "echo 403"],
    ["a service that is down", "echo 503"],
    ["no connection", "echo 000; return 7"],
  ])("starts the agent with %s", (_, answer) => {
    expect(runCheck({ agent: "codex", answer, key: "good" })).toEqual([
      "the agent starts",
    ]);
  });

  it("sends the key on standard input, where no other process can read it", () => {
    const answer =
      'case "$sent, not $*" in *good*good*) echo 401 ;; *good*) echo 200 ;; *) echo 401 ;; esac';
    expect(runCheck({ agent: "codex", answer, key: "good" })).toEqual([
      "the agent starts",
    ]);
  });
});
