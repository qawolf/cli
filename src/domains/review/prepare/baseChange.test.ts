import { afterEach, describe, expect, it } from "bun:test";

import { emptyReviewState } from "~/core/review/state.js";
import { makeTmpDirTracker } from "~/shell/tmpDir.testUtils.js";

import { makePullRequest } from "./prepare.testUtils.js";

const tmp = makeTmpDirTracker("qawolf-base-change-");
afterEach(() => tmp.cleanup());

const full = "# Review pull request";
const second = "# Look again at";

describe("a pull request that changed its base branch", () => {
  it.each([
    [
      "from another base",
      { reviewedBaseBranch: "next", reviewedMergeBase: "older-fork-point" },
    ],
    [
      "into another branch with the same base",
      { reviewedBaseBranch: "next", reviewedMergeBase: "fork-point" },
    ],
    ["by a version that kept no base", {}],
    [
      "for this base before it was another one for a while",
      { reviewedBaseBranch: "main", reviewedMergeBase: "fork-point" },
    ],
  ])(
    "gets a full review of the same commit, reviewed %s",
    async (_, before) => {
      const { event, first, prepare } = await makePullRequest(
        await tmp.makeTmpDir(),
      );
      const { read } = await prepare({
        payload: {
          ...event("edited"),
          changes: { base: { ref: { from: "next" } } },
        },
        state: {
          ...emptyReviewState,
          lane: "fast",
          reviewedCommit: first,
          ...before,
        },
      });
      expect(await read("prompt.md")).toContain(full);
    },
  );

  it.each([
    ["ahead", second],
    ["behind", full],
    ["diverged", full],
  ])(
    "reads a small push after the base moved %s as: %s",
    async (status, prompt) => {
      const { changedFile, first, prepare } = await makePullRequest(
        await tmp.makeTmpDir(),
      );
      const { read } = await prepare({
        handlers: {
          [`GET /repos/acme/shop/compare/0ld...${first}`]: {
            body: { files: [changedFile], status: "ahead" },
          },
          "GET /repos/acme/shop/compare/older-fork-point...fork-point": {
            body: { files: [], status },
          },
        },
        state: {
          ...emptyReviewState,
          lane: "fast",
          reviewedBaseBranch: "main",
          reviewedCommit: "0ld",
          reviewedMergeBase: "older-fork-point",
        },
      });
      expect(await read("prompt.md")).toContain(prompt);
    },
  );
});
