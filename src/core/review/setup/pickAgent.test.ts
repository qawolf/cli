import { describe, expect, it } from "bun:test";

import {
  type AgentSignals,
  findWorkflowAgents,
  pickAgent,
} from "./pickAgent.js";

const nothing: AgentSignals = {
  asked: undefined,
  existing: undefined,
  secrets: new Set(),
  signedIn: [],
  workflowUses: [],
};
const claudeWorkflow = findWorkflowAgents([
  {
    path: ".github/workflows/claude.yml",
    text: "uses: anthropics/claude-code-action@v1",
  },
]);

describe("pickAgent", () => {
  it("takes what the workflows use before a secret, and a secret before a sign-in", () => {
    const signals: AgentSignals = {
      ...nothing,
      secrets: new Set(["CURSOR_API_KEY"]),
      signedIn: ["claude"],
      workflowUses: claudeWorkflow,
    };
    expect(pickAgent(signals).agent).toBe("claude");
    expect(pickAgent({ ...signals, workflowUses: [] }).agent).toBe("cursor");
    expect(
      pickAgent({ ...signals, secrets: new Set(), workflowUses: [] }).agent,
    ).toBe("claude");
  });

  it("falls back to Codex and says so", () => {
    expect(pickAgent(nothing)).toEqual({
      agent: "codex",
      why: "Nothing pointed to another agent.",
    });
  });

  it("lets the person override everything", () => {
    expect(
      pickAgent({ ...nothing, asked: "cursor", existing: "claude" }).agent,
    ).toBe("cursor");
  });
});
