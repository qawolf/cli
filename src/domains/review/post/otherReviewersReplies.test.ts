import { describe, expect, it } from "bun:test";

import type { AnswerResult } from "~/core/review/result.js";

import {
  agreeing,
  post,
  pullWithComment,
  repliesIn,
  stateOf,
} from "./otherReviewers.testUtils.js";
import { weakTest } from "./results.testUtils.js";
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
