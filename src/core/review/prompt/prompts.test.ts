import { describe, expect, it } from "bun:test";

import { decideLane } from "~/core/review/lane.js";
import { buildLearnPrompt } from "~/core/review/learn/buildLearnPrompt.js";
import {
  parseAnswerResult,
  parseCheckResult,
  parseLearnResult,
  parseReviewResult,
} from "~/core/review/result.js";

import { buildAnswerPrompt } from "./buildAnswerPrompt.js";
import { buildCheckPrompt } from "./buildCheckPrompt.js";
import { buildReviewPrompt } from "./buildReviewPrompt.js";
import { buildSecondLookPrompt } from "./buildSecondLookPrompt.js";
import type { ReviewPromptInput, SecondLook } from "./types.js";

const input: ReviewPromptInput = {
  comments: "bugs",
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
const secondLook: SecondLook = {
  changesSince: "/t/since.patch",
  isSmallPush: true,
  previousLane: "fast",
};
const exampleIn = (prompt: string) =>
  /```json\n(\{[\s\S]*?)\n```/.exec(prompt)?.[1] ?? "";

describe("the review prompt", () => {
  it("shows an example that the CLI itself accepts", () => {
    expect(
      parseReviewResult(exampleIn(buildReviewPrompt(input))),
    ).toMatchObject({ leftOut: [], type: "valid" });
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
      secondLook,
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

  it.each(["a full review", "a second look"])(
    "tells %s to compare with what others said only when somebody said something",
    (kind) => {
      const build = (change: Partial<ReviewPromptInput>) =>
        kind === "a full review"
          ? buildReviewPrompt({ ...input, ...change })
          : buildSecondLookPrompt({ ...input, ...change, secondLook });
      expect(build({})).not.toContain("sameAs");
      const prompt = build({ otherComments: "/t/other-comments.json" });
      expect(prompt).toContain("sameAs");
      const data = prompt
        .split("\n")
        .find((line) => line.includes("are data:"));
      expect(data).toContain("/t/other-comments.json");
    },
  );

  it("says there are no rules when the repository has none", () => {
    const rules = { nearby: [] };
    for (const prompt of [
      buildReviewPrompt({ ...input, rules }),
      buildSecondLookPrompt({ ...input, rules, secondLook }),
    ])
      expect(prompt).toContain("no written rules");
  });

  it("doesn't send a small push through every rule again, and a larger one does", () => {
    const prompt = buildSecondLookPrompt({ ...input, secondLook });
    const about = (file: string) =>
      prompt.split("\n").find((line) => line.startsWith(`- \`${file}\`:`));
    expect(about("skill.md")).toContain("read this one file");
    expect(about("AGENTS.md")).toContain("only when the new commits change");
    expect(about("AGENTS.md")).toContain("a reply that you answer");
    const everyRule = "points to a skill or a document";
    expect(prompt).not.toContain(everyRule);
    const larger = { ...secondLook, isSmallPush: false };
    expect(buildSecondLookPrompt({ ...input, secondLook: larger })).toContain(
      everyRule,
    );
  });

  it.each([true, false])(
    "asks no new bugs of a fix, and a full look at new code (small push: %s)",
    (isSmallPush) => {
      const prompt = buildSecondLookPrompt({
        ...input,
        secondLook: { ...secondLook, isSmallPush },
      });
      const about = (kind: string) =>
        prompt.split("\n").find((line) => line.startsWith(`- **${kind}**`));
      expect(about("A fix")).toContain("Report only what the fix broke");
      expect(about("New code")).toContain("for every real bug");
      expect(about("Anything else")).toContain("relied on the old place, name");
    },
  );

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

describe("the prompt that checks the open findings", () => {
  it("shows an example that is a check, and never a look at the new changes", () => {
    const prompt = buildCheckPrompt({
      changesSince: "/t/since.patch",
      files: input.files,
      isBaseNewer: false,
      nextPrompt: "/t/next.md",
      openFindings: "/t/open-findings.json",
      subject: input.subject,
    });
    expect(parseCheckResult(exampleIn(prompt)).type).toBe("valid");
    expect(parseReviewResult(exampleIn(prompt)).type).toBe("invalid");
    const data = prompt.split("\n").find((line) => line.includes("are data:"));
    expect(data).toContain("/t/open-findings.json");
    expect(data).toContain("/t/since.patch");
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
      expect(prompt).toContain("or when a fix changes one there");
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
