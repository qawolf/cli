import { describe, expect, it } from "bun:test";

import type { AnswerResult, Finding } from "~/core/review/result.js";
import { readStateBlock } from "~/core/review/state.js";

import { makePullRequest } from "./pullRequest.testUtils.js";
import { slowResult, twiceSaved, weakTest } from "./results.testUtils.js";
import {
  checksOf,
  replyTo,
  resolveThread,
  runPost,
  seen,
} from "./runPost.testUtils.js";

type RunOptions = Parameters<typeof runPost>[2];

const woken: RunOptions = {
  isAppWokenByThreads: true,
  isWorkflowWokenByThreads: true,
};
const unclearName: Finding = {
  ...weakTest,
  line: 39,
  title: "The name hides that it saves",
  why: "A reader expects it to only read.",
};

function ownedPullRequest() {
  const pull = makePullRequest();
  pull.codeowners = "* @runs-owner";
  return pull;
}

async function reviewedWith(
  findings: Finding[],
  options: RunOptions = woken,
  pull = ownedPullRequest(),
) {
  await runPost(pull, { ...slowResult, findings }, options);
  return pull;
}

function settleFirst(pull: ReturnType<typeof makePullRequest>): AnswerResult {
  const id = readStateBlock(pull.comments[0]?.body ?? "")?.findings[0]?.id;
  if (id === undefined) throw new Error("The review found nothing.");
  return { answers: [{ action: "settle", id, note: "OK." }], version: 1 };
}

const headingOf = (pull: ReturnType<typeof makePullRequest>) =>
  seen(pull.comments[0]?.body).split("\n")[0];

describe("a Slow review with open suggestions, where a resolved thread wakes it", () => {
  it("asks nobody yet, and says what it waits for", async () => {
    const pull = await reviewedWith([weakTest, unclearName]);
    expect(pull.threads).toHaveLength(2);
    expect(pull.requested).toEqual([]);
    expect(checksOf(pull)).toMatchObject([
      { conclusion: "success", title: "Waiting on 2 suggestions" },
    ]);
    const summary = pull.comments[0]?.body;
    expect(summary).not.toContain("@runs-owner");
    expect(headingOf(pull)).toBe("### 👀 Waiting on 2 suggestions");
    expect(seen(summary)).toContain(
      "so @runs-owner reviews it once these suggestions are settled.",
    );
    expect(seen(summary)).toContain("or resolve its thread.");
    expect(seen(summary)).not.toContain("review again");
    expect(seen(summary)).not.toContain("They own this code");
  });

  it("asks the owner once the last thread is resolved, with no agent and no reply", async () => {
    const pull = await reviewedWith([weakTest, unclearName]);
    await runPost(pull, undefined, { ...woken, ...resolveThread(pull, 0) });
    expect(pull.requested).toEqual([]);
    expect(headingOf(pull)).toBe("### 👀 Waiting on 1 suggestion");

    await runPost(pull, undefined, { ...woken, ...resolveThread(pull, 1) });
    expect(pull.requested).toEqual(["runs-owner"]);
    expect(headingOf(pull)).toBe("### 👀 Waiting on @runs-owner");
    expect(pull.comments[0]?.body).not.toContain("waits-for-threads");
  });

  it("leaves a newer commit to its own review", async () => {
    const pull = await reviewedWith([weakTest]);
    const run = resolveThread(pull);
    pull.head = "f00".padEnd(40, "0");
    const { answer, writes } = await runPost(pull, undefined, {
      ...woken,
      ...run,
    });
    expect(answer).toBeUndefined();
    expect(writes).toEqual([]);
  });

  it("asks the owner once a reply settles the last one", async () => {
    const pull = await reviewedWith([weakTest]);
    const run = replyTo(pull, "The next test counts them.");
    await runPost(pull, settleFirst(pull), { ...woken, ...run });
    expect(pull.requested).toEqual(["runs-owner"]);
  });

  it("keeps waiting while a reply leaves another one open", async () => {
    const pull = await reviewedWith([weakTest, unclearName]);
    const run = replyTo(pull, "The next test counts them.");
    await runPost(pull, settleFirst(pull), { ...woken, ...run });
    expect(pull.requested).toEqual([]);
    expect(headingOf(pull)).toBe("### 👀 Waiting on 1 suggestion");
  });

  it("never waits for a suggestion that has no thread to resolve", async () => {
    const pull = ownedPullRequest();
    pull.refusedLines = [weakTest.line];
    await reviewedWith([weakTest], woken, pull);
    expect(pull.threads).toEqual([]);
    expect(pull.requested).toEqual(["runs-owner"]);
  });

  it("never waits for a suggestion whose comment someone deleted", async () => {
    const pull = await reviewedWith([weakTest]);
    pull.threads = [];
    await runPost(pull, slowResult, woken);
    expect(pull.requested).toEqual(["runs-owner"]);
  });

  it("keeps naming a reviewer who was asked before the suggestions came", async () => {
    const pull = await reviewedWith([]);
    await reviewedWith([weakTest], woken, pull);
    expect(pull.requested).toEqual(["runs-owner"]);
    expect(headingOf(pull)).toBe("### 👀 Waiting on @runs-owner");
  });

  it("puts a blocking finding first", async () => {
    const pull = await reviewedWith([twiceSaved, weakTest]);
    expect(pull.requested).toEqual([]);
    expect(headingOf(pull)).toBe("### ❌ 1 blocking finding");
  });
});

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
