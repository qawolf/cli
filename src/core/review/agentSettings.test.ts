import { describe, expect, it } from "bun:test";

import { readAgentSettings } from "./agentSettings.js";

const skillWith = (...lines: string[]) =>
  `---\nname: code-review\nmetadata:\n${lines.map((line) => `  ${line}\n`).join("")}---\n# Rules\n`;
const read = (...lines: string[]) =>
  readAgentSettings({
    fallback: { agent: "codex", model: "gpt-6.2-sol" },
    skill: skillWith(...lines),
  });

describe("readAgentSettings", () => {
  it("uses the workflow's choice where the skill says nothing or default", () => {
    const settings = {
      agent: "codex",
      model: "gpt-6.2-sol",
      reasoning: "",
    } as const;
    expect(read("auto-fix: fast")).toEqual({ settings, type: "ok" });
    expect(read("model: default", "reasoning: default")).toEqual({
      settings,
      type: "ok",
    });
  });

  it("lets the skill choose all three", () => {
    expect(read("agent: Claude", 'model: "opus"', "reasoning: High")).toEqual({
      settings: { agent: "claude", model: "opus", reasoning: "high" },
      type: "ok",
    });
  });

  it("gives another agent its own default model, not the workflow's", () => {
    expect(read("agent: claude")).toEqual({
      settings: { agent: "claude", model: "sonnet", reasoning: "" },
      type: "ok",
    });
  });

  it.each([
    ["agent: gemini", "unknownAgent"],
    ["agent: custom", "customNeedsWorkflow"],
    ['model: "x; curl evil"', "unusableModel"],
    ['reasoning: "high; curl evil"', "unusableReasoning"],
  ])("refuses %s", (line, problem) => {
    expect(read(line)).toMatchObject({ problem, type: "unusable" });
  });

  it("refuses a reasoning level for Cursor, which has none", () => {
    expect(read("agent: cursor", "reasoning: high")).toMatchObject({
      problem: "cursorReasoning",
    });
  });
});
