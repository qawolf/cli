import { describe, expect, it } from "bun:test";

import { applyAskedSettings, readKeptAgent } from "./planSkill.js";

const skill = `---
name: code-review
metadata:
  always-slow: "/src/billing/"
  agent: "codex"
  model: "gpt-6.2-sol"
  reasoning: "high"
---
# Our rules
  agent: "codex"
`;

describe("applyAskedSettings", () => {
  it("changes only the settings, and drops a reasoning level the new agent may not know", () => {
    const changed = applyAskedSettings({
      agent: "claude",
      asked: { agent: "claude", model: undefined },
      model: "sonnet",
      skill,
    });
    expect(changed).toBe(
      skill
        .replace('  agent: "codex"', '  agent: "claude"')
        .replace("gpt-6.2-sol", "sonnet")
        .replace('"high"', '"default"'),
    );
  });

  it("keeps the reasoning when only the model changes", () => {
    const changed = applyAskedSettings({
      agent: "codex",
      asked: { agent: undefined, model: "gpt-6.1-terra" },
      model: "gpt-6.1-terra",
      skill,
    });
    expect(changed).toBe(skill.replace("gpt-6.2-sol", "gpt-6.1-terra"));
  });

  it("adds the settings to a skill from before they existed", () => {
    const changed = applyAskedSettings({
      agent: "claude",
      asked: { agent: "claude", model: undefined },
      model: "sonnet",
      skill:
        '---\nname: code-review\nmetadata:\n  always-slow: "/src/billing/"\n  auto-fix: "all"\nlicense: MIT\n---\n# Our rules\n',
    });
    expect(changed).toBe(
      '---\nname: code-review\nmetadata:\n  always-slow: "/src/billing/"\n  auto-fix: "all"\n  agent: "claude"\n  model: "sonnet"\n  reasoning: "default"\nlicense: MIT\n---\n# Our rules\n',
    );
  });

  it("adds a block for them where there is none, and touches no text without a header", () => {
    const change = (text: string) =>
      applyAskedSettings({
        agent: "codex",
        asked: { agent: undefined, model: "gpt-6.1-terra" },
        model: "gpt-6.1-terra",
        skill: text,
      });
    expect(change("---\nname: code-review\n---\n")).toBe(
      '---\nname: code-review\nmetadata:\n  agent: "codex"\n  model: "gpt-6.1-terra"\n---\n',
    );
    expect(change("our rules\n")).toBe("our rules\n");
  });

  it("leaves the skill alone when nothing was asked", () => {
    const changed = applyAskedSettings({
      agent: "claude",
      asked: { agent: undefined, model: undefined },
      model: "sonnet",
      skill,
    });
    expect(changed).toBe(skill);
  });
});

describe("readKeptAgent", () => {
  it("prefers the skill's agent, unless the workflow runs the team's own command", () => {
    expect(readKeptAgent({ inWorkflow: "claude", skill })).toBe("codex");
    expect(readKeptAgent({ inWorkflow: "custom", skill })).toBe("custom");
    expect(readKeptAgent({ inWorkflow: "claude", skill: undefined })).toBe(
      "claude",
    );
  });
});
