import { describe, expect, it } from "bun:test";

import type { AnswerResult } from "~/core/review/result.js";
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
import {
  headingOf,
  ownedPullRequest,
  reviewedWith,
  unclearName,
  woken,
} from "./waitingReview.testUtils.js";

function settleFirst(pull: ReturnType<typeof makePullRequest>): AnswerResult {
  const id = readStateBlock(pull.comments[0]?.body ?? "")?.findings[0]?.id;
  if (id === undefined) throw new Error("The review found nothing.");
  return { answers: [{ action: "settle", id, note: "OK." }], version: 1 };
}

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

  it("starts a new review when the base moved under the same commit", async () => {
    const pull = await reviewedWith([weakTest]);
    const run = resolveThread(pull);
    pull.mergeBase = "b05e".padEnd(40, "0");
    await runPost(pull, undefined, { ...woken, ...run });
    expect(pull.started).toEqual([{ "pull-request": "12" }]);
    expect(pull.requested).toEqual([]);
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

  it("asks the owner when the threads were resolved before the app could see the wait", async () => {
    const pull = ownedPullRequest();
    pull.onSummary = () =>
      pull.threads.forEach((thread) => {
        thread.isResolved = true;
      });
    await reviewedWith([weakTest, unclearName], woken, pull);
    expect(pull.requested).toEqual(["runs-owner"]);
    expect(headingOf(pull)).toBe("### 👀 Waiting on @runs-owner");
    expect(pull.comments).toHaveLength(1);
  });

  it("still asks the owner at once when someone else approved already", async () => {
    const pull = ownedPullRequest();
    pull.reviews.push({
      body: "",
      commit: pull.head,
      id: 9,
      login: "riley",
      state: "APPROVED",
    });
    await reviewedWith([weakTest], woken, pull);
    expect(pull.requested).toEqual(["runs-owner"]);
    expect(headingOf(pull)).toBe("### ✅ Passed, approved by @riley");
  });

  it("says at once that a person has to pick a reviewer when it finds nobody", async () => {
    const pull = await reviewedWith([weakTest], woken, makePullRequest());
    expect(pull.requested).toEqual([]);
    expect(headingOf(pull)).toBe("### 👀 Waiting on a reviewer");
    expect(pull.comments[0]?.body).not.toContain("waits-for-threads");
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

  it("needs no second look at the threads while a finding blocks", async () => {
    const pull = ownedPullRequest();
    pull.onSummary = () => {
      pull.refusesThreadReads = true;
    };
    const result = { ...slowResult, findings: [twiceSaved, weakTest] };
    const { answer } = await runPost(pull, result, woken);
    expect(answer?.error).toBeUndefined();
    expect(headingOf(pull)).toBe("### ❌ 1 blocking finding");
  });
});
