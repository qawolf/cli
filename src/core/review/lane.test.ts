import { describe, expect, it } from "bun:test";

import { decideLane, readAlwaysSlow } from "./lane.js";

const fast = { agentLane: "fast", agentReason: "Only copy changes." } as const;

describe("decideLane", () => {
  it("keeps the agent's lane and reason for an ordinary change", () => {
    expect(
      decideLane({ ...fast, changedPaths: ["src/cart/empty.tsx"] }),
    ).toEqual({ lane: "fast", reason: "Only copy changes." });
  });

  it("keeps the agent's reason when the agent already chose Slow", () => {
    expect(
      decideLane({
        agentLane: "slow",
        agentReason: "It changes what a customer is charged.",
        changedPaths: [".github/workflows/ci.yml"],
      }),
    ).toEqual({
      lane: "slow",
      reason: "It changes what a customer is charged.",
    });
  });

  it.each([
    [".github/workflows/ci.yml", "It changes a workflow."],
    [".github/actions/setup/action.yml", "It changes a workflow."],
    [".gitlab-ci.yml", "It changes a workflow."],
    ["CODEOWNERS", "It changes who owns the code."],
    [".github/CODEOWNERS", "It changes who owns the code."],
    ["docs/CODEOWNERS", "It changes who owns the code."],
    [
      ".agents/skills/code-review/SKILL.md",
      "It changes the rules this review follows.",
    ],
    ["packages/billing/AGENTS.md", "It changes the rules this review follows."],
    [
      ".codex/config.toml",
      "It changes the settings of the agent that reviews.",
    ],
    [
      ".claude/settings.json",
      "It changes the settings of the agent that reviews.",
    ],
  ])("puts %s in Slow whatever the agent says", (path, reason) => {
    expect(decideLane({ ...fast, changedPaths: ["src/a.ts", path] })).toEqual({
      lane: "slow",
      reason,
    });
  });

  it.each([".agents", ".agents/skills", ".agents/skills/code-review"])(
    "is Slow when %s becomes a link, which changes the skill that is read",
    (path) => {
      expect(decideLane({ ...fast, changedPaths: [path] }).lane).toBe("slow");
    },
  );

  it.each([
    ".github",
    ".github/workflows",
    ".github/actions",
    ".gitlab",
    ".gitlab/ci",
    ".codex",
    ".claude",
    ".claude/hooks",
    ".cursor",
  ])("is Slow when %s becomes a link to files the change adds", (path) => {
    const changedPaths = ["assets/cfg/settings.json", path];
    expect(decideLane({ ...fast, changedPaths }).lane).toBe("slow");
  });

  it("does not mistake a similar name for a protected file", () => {
    const changedPaths = [
      ".github/ISSUE_TEMPLATE/bug.md",
      ".claude/notes.md",
      ".cursorignore",
      "src/CODEOWNERS.test.ts",
      "docs/AGENTS.md.txt",
      "examples/.github/workflows/ci.yml",
      ".agents/skills/code-review-notes/SKILL.md",
    ];
    expect(decideLane({ ...fast, changedPaths }).lane).toBe("fast");
  });

  it("follows the team's own list from the skill, whatever the agent says", () => {
    const alwaysSlow = readAlwaysSlow(
      '---\nname: code-review\nmetadata:\n  always-slow: "/src/billing/ *.sql"\n---\n# Rules\n',
    );
    const laneOf = (path: string) =>
      decideLane({ ...fast, alwaysSlow, changedPaths: [path] }).lane;
    expect(laneOf("src/billing/charge.ts")).toBe("slow");
    expect(laneOf("db/2026/add.sql")).toBe("slow");
    expect(laneOf("docs/src/billing/notes.md")).toBe("fast");
  });

  it("reads no list outside the frontmatter", () => {
    expect(readAlwaysSlow("# Rules\n  always-slow: src/\n")).toEqual([]);
    expect(readAlwaysSlow("---\nname: x\n---\n  always-slow: src/")).toEqual(
      [],
    );
  });
});
