import { describe, expect, it } from "bun:test";

import { buildSecondLookPrompt } from "./buildSecondLookPrompt.js";

describe("the prompt for a second look", () => {
  it.each([true, false])(
    "keeps a rarer version of a fixed problem out of the last check (small push: %s)",
    (isSmallPush) => {
      const prompt = buildSecondLookPrompt({
        comments: "bugs",
        earlier: { open: "/t/open-findings.json", settled: undefined },
        files: {
          changedFiles: "/t/changed-files.md",
          codeFolder: "/t/head",
          diff: "/t/diff.patch",
          pullRequest: "/t/pull-request.md",
          result: "/t/result.json",
        },
        isListCut: false,
        rules: { nearby: [] },
        secondLook: {
          changesSince: "/t/since.patch",
          isSmallPush,
          previousLane: "fast",
        },
        subject: "pull request #12 in acme/shop",
      });
      expect(prompt).toContain("Read each reason in `considered` again");
      expect(
        prompt.split("\n").find((line) => line.startsWith("- **A fix**")),
      ).toContain(
        "Leave it out of `findings` and of `considered`, also in the last check.",
      );
    },
  );
});
