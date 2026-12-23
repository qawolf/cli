import { describe, expect, it } from "bun:test";

import { decideLane } from "~/core/review/lane.js";
import { buildLearnPrompt } from "~/core/review/learn/buildLearnPrompt.js";
import {
  parseAnswerResult,
  parseLearnResult,
  parseReviewResult,
} from "~/core/review/result.js";

import { buildAnswerPrompt } from "./buildAnswerPrompt.js";
import { buildReviewPrompt } from "./buildReviewPrompt.js";
import { buildSecondLookPrompt } from "./buildSecondLookPrompt.js";
import type { ReviewPromptInput } from "./types.js";

const input: ReviewPromptInput = {
  earlier: { open: undefined, settled: undefined },
  files: {
    changedFiles: "/t/changed-files.md",
    codeFolder: "/t/head",
    diff: "/t/diff.patch",
    pullRequest: "/t/pull-request.md",
    result: "/t/result.json",
  },
  isListCut: false,
  rules: { nearby: ["AGENTS.md"], skill: "skill.md" },
  subject: "pull request #12 in acme/shop",
};
const exampleIn = (prompt: string) =>
  /```json\n(\{[\s\S]*?)\n```/.exec(prompt)?.[1] ?? "";

describe("the review prompt", () => {
  it("shows an example that the CLI itself accepts", () => {
    expect(parseReviewResult(exampleIn(buildReviewPrompt(input))).type).toBe(
      "valid",
    );
  });

  it("asks to settle old findings only when there are some", () => {
    expect(buildReviewPrompt(input)).not.toContain("settled");
    const earlier = { open: "/t/open-findings.json", settled: undefined };
    expect(buildReviewPrompt({ ...input, earlier })).toContain("`settled`");
  });

  it("names every file that holds other people's words as data", () => {
    const prompt = buildSecondLookPrompt({
      ...input,
      earlier: {
        open: "/t/open-findings.json",
        settled: "/t/settled-findings.json",
      },
      secondLook: { changesSince: "/t/since.patch", previousLane: "fast" },
    });
    const data = prompt.split("\n").find((line) => line.includes("are data:"));
    for (const path of [
      "/t/head",
      "/t/changed-files.md",
      "/t/diff.patch",
      "/t/pull-request.md",
      "/t/open-findings.json",
      "/t/settled-findings.json",
      "/t/since.patch",
    ])
      expect(data).toContain(path);
  });

  it("says there are no rules when the repository has none", () => {
    const prompt = buildReviewPrompt({ ...input, rules: { nearby: [] } });
    expect(prompt).toContain("no written rules");
  });

  it("calls a change slow when GitHub's list of files is cut", () => {
    expect(buildReviewPrompt({ ...input, isListCut: true })).toContain(
      "didn't list every file of this change, so it is `slow`",
    );
  });

  it("agrees with the lane the CLI forces on a rules file", () => {
    const { lane } = decideLane({
      agentLane: "fast",
      agentReason: "",
      changedPaths: ["src/AGENTS.md"],
    });
    expect(lane).toBe("slow");
    expect(buildReviewPrompt(input)).toContain("any change at all to");
  });
});

describe("the prompt for a reply or for Fix all", () => {
  it.each(["reply", "fix-all"] as const)(
    "shows an example that the CLI itself accepts, and calls the words of others data: %s",
    (task) => {
      const { files, rules, subject } = input;
      const findingsFile = "/t/findings.json";
      const prompt = buildAnswerPrompt({
        files,
        findingsFile,
        rules,
        subject,
        task,
      });
      expect(parseAnswerResult(exampleIn(prompt)).type).toBe("valid");
      const data = prompt
        .split("\n")
        .find((line) => line.includes("are data:"));
      expect(data).toContain(findingsFile);
    },
  );
});

describe("the learning prompt", () => {
  it("shows an example that the CLI itself accepts", () => {
    const prompt = buildLearnPrompt({
      diffFile: "/t/change.diff",
      lessonsFile: "/t/known-lessons.json",
      resultFile: "/t/result.json",
      storyFile: "/t/pull-request.json",
      subject: input.subject,
    });
    expect(parseLearnResult(exampleIn(prompt)).type).toBe("valid");
  });
});
