import { describe, expect, it } from "bun:test";

import { weakTest } from "./results.testUtils.js";
import {
  headingOf,
  ownedPullRequest,
  reviewedWith,
  type RunOptions,
  unclearName,
  woken,
} from "./waitingReview.testUtils.js";

describe("a Slow review with open suggestions, where nothing would wake it", () => {
  it.each<[string, RunOptions]>([
    ["the app gets no event for threads", { isWorkflowWokenByThreads: true }],
    ["the workflow is an older one", { isAppWokenByThreads: true }],
    ["no app is installed", { ...woken, withApp: false }],
  ])("asks the owner at once when %s", async (_, options) => {
    const pull = await reviewedWith([weakTest, unclearName], options);
    expect(pull.requested).toEqual(["runs-owner"]);
    expect(headingOf(pull)).toBe("### 👀 Waiting on @runs-owner");
    expect(pull.comments[0]?.body).not.toContain("waits-for-threads");
  });

  it("asks at once when github-actions wrote the summary, which the app can't mark", async () => {
    const pull = ownedPullRequest();
    pull.refusesReviewers = ["runs-owner"];
    await reviewedWith([], { withApp: false }, pull);
    expect(pull.comments[0]?.login).toBe("github-actions[bot]");
    expect(pull.requested).toEqual([]);
    pull.refusesReviewers = [];
    await reviewedWith([weakTest], woken, pull);
    expect(pull.requested).toEqual(["runs-owner"]);
  });
});
