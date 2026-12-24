import { describe, expect, it } from "bun:test";

import type { AnswerResult } from "~/core/review/result.js";

import {
  agreeing,
  post,
  pullWithComment,
  repliesIn,
  stateOf,
} from "./otherReviewers.testUtils.js";
import { makeResult, twiceSaved, weakTest } from "./results.testUtils.js";
import { checksOf, replyTo, runPost } from "./runPost.testUtils.js";

async function agreedPull(finding = agreeing()) {
  const pull = pullWithComment();
  await post(pull, [finding]);
  const id = stateOf(pull)?.findings[0]?.id ?? "";
  const answer = (
    action: "defer" | "hold" | "none" | "settle",
    note = "Both are kept on purpose.",
  ): AnswerResult => ({
    answers: [action === "none" ? { action, id } : { action, id, note }],
    version: 1,
  });
  return { answer, pull };
}

describe("a reply in another reviewer's thread that this review agreed in", () => {
  it("can settle it, and their thread stays theirs to resolve", async () => {
    const { answer, pull } = await agreedPull();
    const run = replyTo(pull, "We want both.");
    await runPost(pull, answer("settle"), run);
    await runPost(pull, answer("settle"), run);
    expect(repliesIn(pull).slice(2)).toEqual([
      "OK, this no longer blocks my review. Both are kept on purpose.",
    ]);
    expect(pull.threads[0]?.isResolved).toBe(false);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
  });

  it("can leave it to a person", async () => {
    const { answer, pull } = await agreedPull();
    await runPost(pull, answer("defer"), replyTo(pull, "Later."));
    expect(repliesIn(pull).at(-1)).toStartWith("OK, not in this pull request.");
    expect(pull.threads[0]?.isResolved).toBe(false);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "neutral" }]);
  });

  it("doesn't hide another blocking problem on the same lines", async () => {
    const { answer, pull } = await agreedPull();
    await runPost(pull, answer("defer"), replyTo(pull, "Later."));
    const title = "A worker that restarts charges the customer twice";
    await post(pull, [{ ...twiceSaved, title }]);
    expect(pull.threads).toHaveLength(2);
    expect(checksOf(pull).at(-1)).toMatchObject({ conclusion: "failure" });
  });

  it("still blocks when it came back after an answer and the summary is lost", async () => {
    const { answer, pull } = await agreedPull();
    await runPost(pull, answer("settle"), replyTo(pull, "We want both."));
    await post(pull, [agreeing()]);
    expect(repliesIn(pull)).toHaveLength(4);
    pull.comments = [];
    await post(pull, []);
    expect(checksOf(pull).at(-1)).toMatchObject({ conclusion: "failure" });
  });

  it("still blocks when it came back and the summary was not updated", async () => {
    const { answer, pull } = await agreedPull();
    await runPost(pull, answer("settle"), replyTo(pull, "We want both."));
    const [summary] = pull.comments;
    const settled = summary?.body ?? "";
    await post(pull, [agreeing()]);
    if (summary !== undefined) summary.body = settled;
    await post(pull, []);
    expect(checksOf(pull).at(-1)).toMatchObject({ conclusion: "failure" });
  });

  it("blocks when a thumbs up became blocking and the summary was not updated", async () => {
    const { pull } = await agreedPull(agreeing(weakTest));
    const [summary] = pull.comments;
    const before = summary?.body ?? "";
    await post(pull, [{ ...weakTest, level: "blocking" }]);
    if (summary !== undefined) summary.body = before;
    await post(pull, []);
    expect(checksOf(pull).at(-1)).toMatchObject({ conclusion: "failure" });
  });

  it("isn't answered by a reply from before it came back", async () => {
    const { answer, pull } = await agreedPull();
    await runPost(pull, answer("settle"), replyTo(pull, "We want both."));
    await post(pull, [agreeing()]);
    const id = stateOf(pull)?.findings[0]?.id ?? "";
    const settled = [{ how: "answered" as const, id, note: "Both stay." }];
    const { log } = await runPost(pull, makeResult({ settled }));
    expect(log).toContain("nobody replied to it");
    expect(checksOf(pull).at(-1)).toMatchObject({ conclusion: "failure" });
  });

  it("doesn't block again when it was fixed and comes back as a suggestion", async () => {
    const { pull } = await agreedPull();
    const id = stateOf(pull)?.findings[0]?.id ?? "";
    const settled = [{ how: "fixed" as const, id, note: "It saves once." }];
    await runPost(pull, makeResult({ settled }), { fix: false });
    await post(pull, [agreeing({ ...twiceSaved, level: "suggestion" })]);
    await post(pull, []);
    expect(checksOf(pull).at(-1)).toMatchObject({ conclusion: "success" });
  });

  it("stays settled a second time when the summary is lost", async () => {
    const { answer, pull } = await agreedPull();
    await runPost(pull, answer("settle"), replyTo(pull, "We want both."));
    await post(pull, [agreeing()]);
    const id = stateOf(pull)?.findings[0]?.id ?? "";
    const said = { body: "Still both.", id: 990, login: "casey" };
    pull.threads[0]?.replies.push(said);
    const settled = [{ how: "answered" as const, id, note: "Both stay." }];
    await runPost(pull, makeResult({ settled }), { fix: false });
    pull.comments = [];
    await post(pull, []);
    expect(checksOf(pull).at(-1)).toMatchObject({ conclusion: "success" });
  });

  it("gets an answer once a suggestion with a thumbs up became blocking", async () => {
    const { answer, pull } = await agreedPull(agreeing(weakTest));
    await post(pull, [{ ...weakTest, level: "blocking" }]);
    expect(repliesIn(pull)).toHaveLength(1);
    expect(repliesIn(pull)[0]).toStartWith("**Blocking: this test passes");
    await runPost(pull, answer("settle"), replyTo(pull, "We want both."));
    expect(repliesIn(pull)).toHaveLength(3);
    expect(checksOf(pull).at(-1)).toMatchObject({ conclusion: "success" });
  });

  it("gets no answer when it needs none", async () => {
    const { answer, pull } = await agreedPull();
    const run = replyTo(pull, "On it, thanks!");
    const { writes } = await runPost(pull, answer("none"), run);
    expect(writes).toEqual([]);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "failure" }]);
  });

  it("is left alone where this review only gave a thumbs up", async () => {
    const { answer, pull } = await agreedPull(agreeing(weakTest));
    const run = replyTo(pull, "Not now.");
    const { writes } = await runPost(pull, answer("settle"), run);
    expect(writes).toEqual([]);
  });
});
