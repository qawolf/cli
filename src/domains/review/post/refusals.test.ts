import { describe, expect, it } from "bun:test";

import { makePullRequest, queueCommit } from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { checksOf, dispatchOf, runPost, seen } from "./runPost.testUtils.js";

describe("a result that can't be used", () => {
  it.each([
    ["no file", undefined, "The review left no result."],
    [
      "a broken file",
      '{"laneReason":"PWNED"',
      "The review left a result that can’t be used.",
    ],
    [
      "another shape",
      '{"version":1,"lane":"PWNED"}',
      "The review left a result that can’t be used.",
    ],
  ])("never counts as passed: %s", async (_, result, problem) => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    const { answer, log } = await runPost(pull, result);
    expect(answer).toBeUndefined();
    expect(seen(pull.comments[0]?.body)).toBe(`### ⚠️ Not reviewed

${problem} Read [the run’s log](https://github.com/acme/shop/actions/runs/77), then run it again from there, or comment \`@qawolf review again\`.

**Slow:** a person has to approve it until the review runs.`);
    expect(checksOf(pull)).toEqual([
      {
        app: "qa-wolf",
        commit: "4e1c9d2",
        conclusion: "failure",
        title: "Not reviewed",
      },
    ]);
    expect(pull.reviews.map(({ state }) => state)).toEqual(["DISMISSED"]);
    expect(pull.labels).toEqual(["slow lane"]);
    expect(`${log}${JSON.stringify(pull)}`).not.toContain("PWNED");
  });
});

describe("an agent whose key doesn't work", () => {
  it.each([
    [
      "missing:OPENAI_API_KEY",
      "The agent has no key. Add it as the secret `OPENAI_API_KEY`.",
    ],
    [
      "refused:ANTHROPIC_API_KEY",
      "The agent’s key was refused. Put a new one in the secret `ANTHROPIC_API_KEY`.",
    ],
    ["", "The review left no result."],
    ["refused:PWNED", "The review left no result."],
    ["PWNED:OPENAI_API_KEY", "The review left no result."],
  ])("says so in the summary: %s", async (keyProblem, problem) => {
    const pull = makePullRequest();
    await runPost(pull, undefined, { keyProblem });
    expect(seen(pull.comments[0]?.body)).toStartWith(
      `### ⚠️ Not reviewed\n\n${problem} Read [the run’s log]`,
    );
  });
});

describe("a pull request that moved", () => {
  it("posts nothing for the old commit", async () => {
    const pull = makePullRequest();
    pull.head = "7c1f0aa".padEnd(40, "0");
    const { answer, writes } = await runPost(pull, makeResult());
    expect(answer).toBeUndefined();
    expect(writes).toEqual([]);
  });

  it("refuses a commit that isn't one, before it asks for a token", async () => {
    const pull = makePullRequest();
    const { answer, log } = await runPost(pull, makeResult(), {
      reviewed: "main",
    });
    expect(answer?.error).toContain("--head-sha");
    expect(log).toBe("");
  });
});

describe("a review job that failed early", () => {
  it("says not reviewed on the newest commit, and reads no result", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult(), { reviewed: "" });
    expect(checksOf(pull)).toMatchObject([
      { commit: "4e1c9d2", conclusion: "failure", title: "Not reviewed" },
    ]);
    expect(pull.reviews).toEqual([]);
  });
});

describe("the log", () => {
  it("hides every token before it says anything", async () => {
    const { log } = await runPost(makePullRequest(), makeResult(), {
      withMergeToken: true,
    });
    expect(log.split("\n").slice(0, 5)).toEqual([
      "::add-mask::workflow-token",
      "::add-mask::merge-token",
      "::add-mask::identity-token",
      "::add-mask::app-token",
      "Posting as the QA Wolf app.",
    ]);
  });
});

describe("the merge queue", () => {
  const payload = dispatchOf({ "queue-commit": queueCommit });

  it.each([
    ["passes", makeResult(), "success"],
    ["fails", makeResult({ findings: [twiceSaved] }), "failure"],
  ])("%s as the pull request did", async (_, result, conclusion) => {
    const pull = makePullRequest();
    await runPost(pull, result);
    await runPost(pull, undefined, { payload });
    expect(checksOf(pull)[1]).toMatchObject({
      app: "qa-wolf",
      commit: "9ae0e00",
      conclusion,
    });
  });

  it("fails and starts a review when nothing reviewed the pull request", async () => {
    const pull = makePullRequest();
    await runPost(pull, undefined, { payload });
    expect(checksOf(pull)[0]).toMatchObject({ conclusion: "failure" });
    expect(pull.started).toEqual([{ "pull-request": "12" }]);
  });

  it("says how to start the review when it can't", async () => {
    const pull = makePullRequest();
    pull.refusesToStart = true;
    const { answer } = await runPost(pull, undefined, { payload });
    expect(checksOf(pull)[0]).toMatchObject({ conclusion: "failure" });
    expect(answer?.error).toContain("pull request 12");
  });

  it("never puts the app's check on a commit that isn't in the queue", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    pull.queueCommit = "";
    const { log } = await runPost(pull, undefined, { payload });
    expect(checksOf(pull)[1]).toMatchObject({ app: "github-actions" });
    expect(log).toContain("does not show this commit in the merge queue");
  });

  it("posts nothing for such a commit when only the app could post", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    pull.queueCommit = "";
    const { answer, writes } = await runPost(pull, undefined, {
      payload,
      withWorkflowToken: false,
    });
    expect(answer?.error).toContain("nothing was posted");
    expect(writes).toEqual([]);
  });

  it("never turns a check that any workflow can post into the app's", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult(), { withApp: false });
    expect(checksOf(pull)[0]).toMatchObject({
      app: "github-actions",
      conclusion: "success",
    });
    await runPost(pull, undefined, { payload });
    expect(checksOf(pull)[1]).toMatchObject({
      app: "qa-wolf",
      conclusion: "failure",
    });
  });
});

describe("other events", () => {
  it("writes nothing for a pull request from a fork", async () => {
    const pull = makePullRequest();
    const payload = {
      action: "opened",
      pull_request: {
        draft: false,
        head: { repo: { full_name: "mallory/shop" } },
        number: 12,
      },
    };
    const { answer, log, writes } = await runPost(pull, makeResult(), {
      event: "pull_request_target",
      payload,
    });
    expect([answer, log, writes]).toEqual([undefined, "", []]);
  });

  it("refuses a fork's pull request that someone starts by hand", async () => {
    const pull = makePullRequest();
    pull.headRepository = "mallory/shop";
    for (const payload of [
      dispatchOf(),
      dispatchOf({ "queue-commit": queueCommit }),
    ]) {
      const { answer, writes } = await runPost(pull, makeResult(), { payload });
      expect(answer?.error).toContain("from a fork");
      expect(writes).toEqual([]);
    }
  });
});
