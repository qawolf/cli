import { describe, expect, it } from "bun:test";

import { makeCtx } from "~/shell/commandContext.testUtils.js";

import { connectDeps } from "./connectDeps.testUtils.js";
import { handleReviewAgain } from "./handleReviewAgain.js";
import {
  type FakePullRequest,
  makePullRequest,
  repository,
} from "./pullRequest.testUtils.js";
import { makeResult } from "./results.testUtils.js";
import { runPost } from "./runPost.testUtils.js";

async function comment(
  pull: FakePullRequest,
  {
    body = "@qawolf review again",
    login = "riley",
    type = "User",
    withApp = true,
    withWorkflowToken = true,
  } = {},
) {
  const ctx = makeCtx();
  const event = { comment: { body, user: { login, type } } };
  await ctx.fs.writeFile(
    "/event.json",
    JSON.stringify({ ...event, action: "created", issue: { number: 12 } }),
  );
  const { deps } = connectDeps(pull, {
    event: "issue_comment",
    withApp,
    withWorkflowToken,
  });
  return handleReviewAgain(ctx, deps);
}

const saidIn = (pull: FakePullRequest) =>
  pull.comments.map(({ body, login }) => [login, body]);

describe("a comment that asks for a new review", () => {
  it("starts one and says where the result goes", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    const [summary] = pull.comments;
    expect(await comment(pull)).toBeUndefined();
    expect(pull.started).toEqual([
      { "pull-request": "12", "whole-pull-request": "true" },
    ]);
    expect(pull.comments).toHaveLength(2);
    expect(saidIn(pull)[1]).toEqual([
      "qa-wolf[bot]",
      `Reviewing the whole pull request again. In about 5 minutes [my summary](https://github.com/${repository}/pull/12#issuecomment-${String(summary?.id)}) has the new result.`,
    ]);
  });

  it("works before the first review, and without the app", async () => {
    const pull = makePullRequest();
    expect(await comment(pull, { withApp: false })).toBeUndefined();
    expect(pull.started).toHaveLength(1);
    expect(pull.comments).toHaveLength(1);
    expect(pull.comments[0]?.login).toBe("github-actions[bot]");
    expect(pull.comments[0]?.body).toContain(
      "the result is in a comment here.",
    );
  });

  it.each([
    ["is closed", { state: "closed" as const }],
    ["is a draft", { isDraft: true }],
    ["is from a fork", { headRepository: "eve/shop" }],
  ])("says why there is none when the pull request %s", async (why, change) => {
    const pull = { ...makePullRequest(), ...change };
    expect(await comment(pull)).toBeUndefined();
    expect(pull.started).toEqual([]);
    expect(saidIn(pull)).toEqual([
      ["qa-wolf[bot]", `No new review: the pull request ${why}.`],
    ]);
  });

  it.each([
    ["someone who can't push", { login: "stranger" }],
    ["a bot", { type: "Bot" }],
    ["a question for Tester", { body: "@qawolf review the flows for this" }],
  ])("does nothing for %s", async (_, change) => {
    const pull = makePullRequest();
    expect(await comment(pull, change)).toBeUndefined();
    expect([pull.started, pull.comments]).toEqual([[], []]);
  });

  it("says so when GitHub doesn't start it", async () => {
    const pull = { ...makePullRequest(), refusesToStart: true };
    const answer = await comment(pull);
    expect(answer?.error).toContain("Could not start the review of #12");
    expect(saidIn(pull)).toEqual([
      [
        "qa-wolf[bot]",
        `I couldn’t start a new review. [The run’s log](https://github.com/${repository}/actions/runs/77) says why.`,
      ],
    ]);
  });

  it("fails before it answers when there is no token to start it with", async () => {
    const pull = makePullRequest();
    const answer = await comment(pull, { withWorkflowToken: false });
    expect(answer?.error).toContain("Pass GH_TOKEN");
    expect(pull.comments).toEqual([]);
  });
});
