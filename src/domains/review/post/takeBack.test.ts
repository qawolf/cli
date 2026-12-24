import { describe, expect, it } from "bun:test";

import { makeCtx } from "~/shell/commandContext.testUtils.js";

import { connectDeps } from "./connectDeps.testUtils.js";
import { handleTakeBack } from "./handleTakeBack.js";
import {
  type FakePullRequest,
  headSha,
  makePullRequest,
} from "./pullRequest.testUtils.js";
import { makeResult } from "./results.testUtils.js";
import { checksOf, runPost } from "./runPost.testUtils.js";

const nextCommit = "77b1f3a".padEnd(40, "0");

const statesOf = ({ reviews }: FakePullRequest) =>
  reviews.map(({ state }) => state);

const pushed = { action: "synchronize" };
const retargetedTo = (ref: string) => ({
  action: "edited",
  changes: { base: { ref: { from: "next" } } },
  pull_request: { base: { ref }, head: { sha: headSha } },
});
const baseChanged = retargetedTo("main");

async function takeBack(
  pull: FakePullRequest,
  { event = pushed as object, number = "12", withApp = true } = {},
) {
  const ctx = makeCtx();
  await ctx.fs.writeFile("/event.json", JSON.stringify(event));
  return handleTakeBack(
    ctx,
    { pullRequest: number },
    connectDeps(pull, { event: "pull_request_target", withApp }).deps,
  );
}

async function approvedThenPushed() {
  const pull = makePullRequest();
  await runPost(pull, makeResult());
  expect(statesOf(pull)).toEqual(["APPROVED"]);
  pull.head = nextCommit;
  return pull;
}

describe("a push after our approval", () => {
  it.each([true, false])(
    "takes the approval back before the new review, with the app: %p",
    async (withApp) => {
      const pull = await approvedThenPushed();
      expect(await takeBack(pull, { withApp })).toBeUndefined();
      expect(statesOf(pull)).toEqual(["DISMISSED"]);
    },
  );

  it("approves the new commit again once its review is clean", async () => {
    const pull = await approvedThenPushed();
    await takeBack(pull);
    await runPost(pull, makeResult(), { reviewed: nextCommit });
    expect(pull.reviews.map(({ commit, state }) => [commit, state])).toEqual([
      [headSha, "DISMISSED"],
      [nextCommit, "APPROVED"],
    ]);
  });

  it("leaves one approval when only the new review ran", async () => {
    const pull = await approvedThenPushed();
    await runPost(pull, makeResult(), { reviewed: nextCommit });
    expect(statesOf(pull)).toEqual(["DISMISSED", "APPROVED"]);
  });

  it("leaves the newest commit's approval, a person's and another workflow's", async () => {
    const pull = await approvedThenPushed();
    await runPost(pull, makeResult(), { reviewed: nextCommit });
    for (const login of ["riley", "github-actions[bot]"])
      pull.reviews.push({
        body: "Looks good.",
        commit: headSha,
        id: pull.reviews.length + 1,
        login,
        state: "APPROVED",
      });
    await takeBack(pull);
    expect(statesOf(pull)).toEqual([
      "DISMISSED",
      "APPROVED",
      "APPROVED",
      "APPROVED",
    ]);
  });

  it("takes back the newest commit's approval when the base branch changed", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    await takeBack(pull);
    expect(statesOf(pull)).toEqual(["APPROVED"]);
    await takeBack(pull, { event: baseChanged });
    expect(statesOf(pull)).toEqual(["DISMISSED"]);
  });

  it("holds the old result back until the new base branch has its review", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    await takeBack(pull);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
    await takeBack(pull, { event: baseChanged });
    expect(pull.checks.at(-1)).toMatchObject({
      body: { external_id: "pull/12", status: "in_progress" },
      commit: headSha,
    });
    expect(checksOf(pull)).toMatchObject([{ conclusion: undefined }]);
    await runPost(pull, makeResult());
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
  });

  it("still takes the approval back when GitHub refuses the check", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    pull.refusesCheck = true;
    const answer = await takeBack(pull, { event: baseChanged });
    expect(answer?.error).toContain("GitHub did not post the check");
    expect(statesOf(pull)).toEqual(["DISMISSED"]);
  });

  it("leaves a newer commit's result alone when an old run starts again", async () => {
    const pull = await approvedThenPushed();
    await runPost(pull, makeResult(), { reviewed: nextCommit });
    await takeBack(pull, { event: baseChanged });
    expect(statesOf(pull)).toEqual(["DISMISSED", "APPROVED"]);
    expect(checksOf(pull).at(-1)?.conclusion).toBe("success");
  });

  it("leaves the result alone when the base branch changed once more", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    await takeBack(pull, { event: retargetedTo("older") });
    expect(statesOf(pull)).toEqual(["APPROVED"]);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
  });

  it("fails when GitHub keeps the approval", async () => {
    const pull = await approvedThenPushed();
    pull.refusesDismissal = true;
    expect((await takeBack(pull))?.error).toContain(
      "GitHub did not take back this review's earlier approval",
    );
    expect(statesOf(pull)).toEqual(["APPROVED"]);
  });

  it.each(["", "0", "12/../13"])("refuses %p as a number", async (number) => {
    expect(await takeBack(makePullRequest(), { number })).toMatchObject({
      error: "--pull-request must be the pull request's number.",
    });
  });
});
