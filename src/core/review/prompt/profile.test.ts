import { describe, expect, it } from "bun:test";

import { buildReviewPrompt } from "./buildReviewPrompt.js";
import { promptProfileOf } from "./profile.js";
import type { ReviewPromptInput } from "./types.js";

const baseInput: ReviewPromptInput = {
  comments: "bugs",
  earlier: { open: undefined, settled: undefined },
  files: {
    changedFiles: "/tmp/changed-files.txt",
    codeFolder: "/tmp/head",
    diff: "/tmp/diff.patch",
    pullRequest: "/tmp/pr.md",
    result: "/tmp/result.json",
  },
  isListCut: false,
  rules: { nearby: ["AGENTS.md"] },
  subject: "pull request #12 in acme/shop",
};

describe("promptProfileOf", () => {
  it("routes claude models to claude, astra models to openai, and sol or other models to universal", () => {
    expect(promptProfileOf({ agent: "claude", model: "sonnet" })).toBe(
      "claude",
    );
    expect(promptProfileOf({ agent: "claude", model: "claude-opus-5-6" })).toBe(
      "claude",
    );
    expect(
      promptProfileOf({ agent: "cursor", model: "claude-sonnet-5-6" }),
    ).toBe("claude");
    expect(promptProfileOf({ agent: "codex", model: "gpt-6.3-astra" })).toBe(
      "openai",
    );
    expect(promptProfileOf({ agent: "codex", model: "gpt-6.2-sol" })).toBe(
      "universal",
    );
    expect(promptProfileOf({ agent: "cursor", model: "auto" })).toBe(
      "universal",
    );
    expect(promptProfileOf({ agent: "custom", model: "default" })).toBe(
      "universal",
    );
    expect(promptProfileOf({})).toBe("universal");
  });
});

describe("buildReviewPrompt profiles", () => {
  it("uses recall-preserving rules with root-cause merging and bug-only rule files for claude", () => {
    const prompt = buildReviewPrompt({ ...baseInput, profile: "claude" });
    expect(prompt).toContain("How unlikely it is never makes it a nitpick.");
    expect(prompt).toContain(
      "Merge findings that share the same root cause or fix into one.",
    );
    expect(prompt).toContain(
      "Don't invent findings just because a rule file exists",
    );
    expect(prompt).not.toContain("An implausible setup that violates");
  });

  it("uses asymmetric serious-harm retention and author-actionable suggestion filtering for openai", () => {
    const prompt = buildReviewPrompt({ ...baseInput, profile: "openai" });
    expect(prompt).toContain("How sure you have to be depends on the result.");
    expect(prompt).toContain(
      "A bug with a serious result always stays, unless you opened the line that prevents it.",
    );
    expect(prompt).toContain("The software still does its job");
    expect(prompt).not.toContain("An implausible setup that violates");
  });

  it("defaults omitted profile to universal", () => {
    const omitted = buildReviewPrompt(baseInput);
    const explicit = buildReviewPrompt({ ...baseInput, profile: "universal" });
    expect(omitted).toBe(explicit);
    expect(omitted).toContain("An implausible setup that violates");
  });
});
