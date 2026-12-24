import { describe, expect, it } from "bun:test";

import {
  agreeing,
  otherId,
  post,
  pullWithComment,
  repliesIn,
  stateOf,
} from "./otherReviewers.testUtils.js";
import { makeResult, twiceSaved, weakTest } from "./results.testUtils.js";
import { checksOf, runPost, seen } from "./runPost.testUtils.js";

const agreed = `**Blocking: a retried run saves the same result twice**

I checked this and agree. Push a fix or reply here, and I’ll look again.`;

describe("a problem that another reviewer already reported", () => {
  it("gets one reply in their thread when it blocks, and still fails the check", async () => {
    const pull = pullWithComment();
    await post(pull, [agreeing()]);
    await post(pull, [agreeing()]);
    await post(pull, [agreeing({ ...twiceSaved, title: "Saved two times" })]);
    expect(pull.threads).toHaveLength(1);
    expect(repliesIn(pull)).toEqual([agreed]);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "failure" }]);
    expect(pull.reviews).toEqual([]);
    expect(seen(pull.comments[0]?.body)).toContain(
      `(https://github.com/acme/shop/pull/12#discussion_r${otherId})`,
    );
  });

  it("gets a thumbs up and no words when it is a suggestion", async () => {
    const pull = pullWithComment();
    await post(pull, [agreeing(weakTest)]);
    await post(pull, [agreeing(weakTest)]);
    expect(pull.reactions).toEqual([
      { by: "qa-wolf[bot]", comment: otherId, content: "+1" },
    ]);
    expect(pull.threads).toHaveLength(1);
    expect(repliesIn(pull)).toEqual([]);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
  });

  it("isn't among the suggestions that the review offers to fix", async () => {
    const pull = pullWithComment();
    const ours = { ...weakTest, title: "The empty list has no test" };
    await post(pull, [agreeing(weakTest), ours], { fix: true });
    expect(seen(pull.comments[0]?.body)).toContain("Fix the suggestion");
  });

  it("goes in their thread with its reason when they posted while this review ran", async () => {
    const pull = pullWithComment();
    await post(pull, [twiceSaved]);
    expect(pull.threads).toHaveLength(1);
    expect(repliesIn(pull)).toHaveLength(1);
    expect(repliesIn(pull)[0]).toContain("If a worker restarts right after");
    expect(repliesIn(pull)[0]).not.toContain("```suggestion");
  });

  it("says what was missed when a person already called it fine", async () => {
    const reply = { body: "Can't happen.", id: 701, login: "casey" };
    const pull = pullWithComment({ replies: [reply] });
    await post(pull, [agreeing()]);
    expect(repliesIn(pull).at(-1)).toContain("If a worker restarts right");
  });

  it("is posted again only when it blocks and their thread is resolved", async () => {
    const pull = pullWithComment({ isResolved: true });
    await post(pull, [agreeing(), agreeing(weakTest)]);
    expect(pull.threads.map(({ login }) => login)).toEqual([
      "other-reviewer[bot]",
      "qa-wolf[bot]",
    ]);
    expect(seen(pull.threads[1]?.body)).toStartWith("**Blocking:");
    expect(repliesIn(pull)).toEqual([]);
    expect(pull.reactions).toEqual([]);
  });

  it.each([
    ["is another problem on that line", { body: "This name is misleading." }],
    ["is by someone who can't push", { login: "stranger" }],
    ["is in another file", { file: "src/other.ts" }],
  ])("doesn't stop a finding when the comment %s", async (_, change) => {
    const pull = pullWithComment(change);
    await post(pull, [twiceSaved]);
    expect(pull.threads).toHaveLength(2);
    expect(repliesIn(pull)).toEqual([]);
  });

  it("posts a finding that names a comment nobody can find", async () => {
    const pull = pullWithComment({ line: 7 });
    await post(pull, [{ ...twiceSaved, sameAs: "123" }]);
    expect(pull.threads).toHaveLength(2);
  });

  it("still reviews when GitHub takes no reaction", async () => {
    const pull = pullWithComment();
    pull.refusesReactions = true;
    const { answer, log } = await post(pull, [agreeing(weakTest)]);
    expect(answer).toBeUndefined();
    expect(log).toContain("did not take a reaction");
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
  });
});

describe("after this review agreed with another reviewer", () => {
  it("says nothing and leaves their thread open once it is fixed", async () => {
    const pull = pullWithComment();
    await post(pull, [agreeing()]);
    const id = stateOf(pull)?.findings[0]?.id ?? "";
    const settled = [{ how: "fixed" as const, id, note: "It saves once." }];
    await runPost(pull, makeResult({ settled }), { fix: false });
    expect(repliesIn(pull)).toEqual([agreed]);
    expect(pull.threads[0]?.isResolved).toBe(false);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
  });

  it("still blocks, without a second reply, when the summary was lost", async () => {
    const pull = pullWithComment();
    await post(pull, [agreeing()]);
    pull.comments = [];
    await runPost(pull, makeResult(), { fix: false });
    expect(repliesIn(pull)).toEqual([agreed]);
    expect(stateOf(pull)?.findings).toMatchObject([
      { commentId: otherId, startedBy: "other-reviewer[bot]", status: "open" },
    ]);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "failure" }]);
  });

  it("remembers which other comments it checked and didn't agree with", async () => {
    const pull = pullWithComment();
    const check = (id: string) =>
      runPost(pull, makeResult({ checkedComments: [id] }));
    await check(`${otherId}:0123abcd`);
    await check(`${otherId}:4567abcd`);
    await runPost(pull, makeResult());
    expect(stateOf(pull)?.checkedComments).toEqual([`${otherId}:4567abcd`]);
    expect(repliesIn(pull)).toEqual([]);
    expect(pull.reactions).toEqual([]);
  });
});
