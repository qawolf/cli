import { describe, expect, it } from "bun:test";

import { reviewCheckName } from "~/core/review/names.js";

import { makePullRequest } from "./pullRequest.testUtils.js";
import { makeResult, slowResult, twiceSaved } from "./results.testUtils.js";
import { runPost, seen } from "./runPost.testUtils.js";

const skillWith = (line: string) => `---\nmetadata:\n  ${line}\n---\n`;
const protectedPullRequest = (
  change: Partial<ReturnType<typeof makePullRequest>> = {},
) => ({
  ...makePullRequest(),
  requiredChecks: [reviewCheckName],
  ...change,
});
const merges = "It merges by itself once";

describe("auto-merge", () => {
  it.each([
    ["is Slow", slowResult],
    ["was not reviewed", undefined],
  ])(
    "turns it on for a clean Fast pull request, and off again when a later commit %s",
    async (_, later) => {
      const pull = protectedPullRequest();
      await runPost(pull, makeResult());
      expect(pull.autoMergeBy).toBe("github-actions");
      expect(seen(pull.comments[0]?.body)).toContain(merges);
      await runPost(pull, later);
      expect(pull.autoMergeBy).toBe("");
      expect(seen(pull.comments[0]?.body)).not.toContain(merges);
    },
  );

  it("turns it on for a clean Slow one only when the skill says all", async () => {
    const pull = protectedPullRequest({ skill: skillWith("auto-merge: all") });
    await runPost(pull, slowResult);
    expect(pull.autoMergeBy).toBe("github-actions");
    const other = protectedPullRequest();
    await runPost(other, slowResult);
    expect(other.autoMergeBy).toBe("");
  });

  it.each([
    [
      "a blocking finding",
      { skill: skillWith("auto-merge: all") },
      makeResult({ findings: [twiceSaved] }),
    ],
    ["off", { skill: skillWith("auto-merge: off") }, makeResult()],
    [
      "a word it doesn't know",
      { skill: skillWith("auto-merge: yes") },
      makeResult(),
    ],
  ])("leaves it off for %s", async (_, change, result) => {
    const pull = protectedPullRequest(change);
    await runPost(pull, result);
    expect(pull.autoMergeBy).toBe("");
  });

  it("merges nothing that a person should see where no review is required", async () => {
    const slow = protectedPullRequest({
      requiresReview: false,
      skill: skillWith("auto-merge: all"),
    });
    const { log } = await runPost(slow, slowResult);
    expect(slow.autoMergeBy).toBe("");
    expect(log).toContain("does not require a review");
    const fast = protectedPullRequest({ requiresReview: false });
    await runPost(fast, makeResult(), { approve: false });
    expect(fast.autoMergeBy).toBe("");
  });

  it.each([
    [
      "its check is not required",
      { requiredChecks: ["ci"] },
      "not required on main",
    ],
    [
      "the repository doesn't allow it",
      { allowsAutoMerge: false },
      "Allow auto-merge",
    ],
  ])("leaves it off and says why when %s", async (_, change, said) => {
    const pull = protectedPullRequest(change);
    const { answer, log } = await runPost(pull, makeResult());
    expect(answer).toBeUndefined();
    expect(pull.autoMergeBy).toBe("");
    expect(log).toContain(said);
  });

  it("skips no workflow on main, unless the team gave it a token that starts them", async () => {
    const change = {
      tree: { ".github/workflows/ci.yml": "on:\n  push:\njobs: {}\n" },
    };
    const pull = protectedPullRequest(change);
    const { log } = await runPost(pull, makeResult());
    expect(pull.autoMergeBy).toBe("");
    expect(log).toContain("ci.yml");
    await runPost(pull, makeResult(), { withMergeToken: true });
    expect(pull.autoMergeBy).toBe("merge-robot");
    await runPost(pull, slowResult, { withMergeToken: true });
    expect(pull.autoMergeBy).toBe("");
  });

  it("looks again on every commit, and turns it off when a rule no longer holds", async () => {
    const unguarded = protectedPullRequest({
      requiresReview: false,
      skill: skillWith("auto-merge: all"),
    });
    await runPost(unguarded, makeResult());
    expect(unguarded.autoMergeBy).toBe("github-actions");
    const { log } = await runPost(unguarded, slowResult);
    expect(unguarded.autoMergeBy).toBe("");
    expect(log).toContain("does not require a review");

    const pull = protectedPullRequest();
    await runPost(pull, makeResult());
    pull.requiredChecks = [];
    await runPost(pull, makeResult());
    expect(pull.autoMergeBy).toBe("");
  });

  it("turns it off for a Slow commit while its older approval still counts", async () => {
    const pull = protectedPullRequest({ skill: skillWith("auto-merge: all") });
    await runPost(pull, makeResult());
    pull.refusesDismissal = true;
    await runPost(pull, slowResult);
    expect(pull.autoMergeBy).toBe("");
  });

  it("never turns off what a person turned on", async () => {
    const pull = protectedPullRequest({ autoMergeBy: "casey" });
    await runPost(pull, makeResult());
    await runPost(pull, slowResult);
    expect(pull.autoMergeBy).toBe("casey");
  });
});
