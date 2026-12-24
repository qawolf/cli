import { describe, expect, it } from "bun:test";

import { readAnswerMarker } from "~/core/review/render/markers.js";
import { readStateBlock } from "~/core/review/state.js";

import { makePullRequest } from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved, weakTest } from "./results.testUtils.js";
import { checksOf, replyTo, runPost, seen } from "./runPost.testUtils.js";

const nextHead = "7c0de11".padEnd(40, "0");
const note = "A retry after a crash still saves it twice.";
const said =
  "Still open in 7c0de11. A retry after a crash still saves it twice.";

const answered = (replies: { body: string }[] = []) =>
  replies.flatMap(({ body }) => readAnswerMarker(body)?.replyId ?? []);

async function pushedAgain(finding = twiceSaved) {
  const pull = makePullRequest();
  await runPost(pull, makeResult({ findings: [finding] }), { fix: false });
  pull.head = nextHead;
  const [known] = readStateBlock(pull.comments[0]?.body ?? "")?.findings ?? [];
  const stillOpen = [{ id: known?.id ?? "", note }];
  const answerTo = (lastReply: number | undefined) => ({
    settled: [],
    stillOpen: stillOpen.map((one) => ({ ...one, lastReply })),
    version: 1,
  });
  const post = (result: object = { settled: [], stillOpen, version: 1 }) =>
    runPost(pull, JSON.stringify(result), { fix: false, reviewed: nextHead });
  const botReplies = () =>
    (pull.threads[0]?.replies ?? []).flatMap(({ body, login }) =>
      login.endsWith("[bot]") ? [seen(body).trim()] : [],
    );
  return { answerTo, botReplies, post, pull, stillOpen };
}

describe("a finding that a push didn't fix", () => {
  it("gets the reason in its thread, once for each commit", async () => {
    const { botReplies, post, pull } = await pushedAgain();
    await post();
    await post();
    expect(botReplies()).toEqual([said]);
    expect(checksOf(pull).at(-1)).toMatchObject({ conclusion: "failure" });
  });

  it("answers the reply that said it was fixed, and opens the thread again", async () => {
    const { answerTo, botReplies, post, pull } = await pushedAgain();
    replyTo(pull, nextHead);
    const [thread] = pull.threads;
    if (!thread) throw new Error("The finding has no thread.");
    thread.isResolved = true;
    const replyId = thread.replies.at(-1)?.id ?? 0;
    const result = answerTo(replyId);
    await post(result);
    await post(result);
    expect(botReplies()).toEqual([said]);
    expect(answered(thread.replies)).toEqual([replyId]);
    expect(thread.isResolved).toBe(false);
  });

  it("leaves a reply that came in later to its own answer", async () => {
    const { answerTo, botReplies, post, pull } = await pushedAgain();
    replyTo(pull, nextHead);
    const result = answerTo(pull.threads[0]?.replies.at(-1)?.id);
    replyTo(pull, "Please fix it.");
    await post(result);
    await post(result);
    expect(botReplies()).toEqual([said]);
    expect(answered(pull.threads[0]?.replies)).toEqual([]);
  });

  it("gets it from a full look too", async () => {
    const { botReplies, post, stillOpen } = await pushedAgain();
    await post({ ...makeResult(), stillOpen });
    expect(botReplies()).toEqual([said]);
  });

  it("gets no reason when it is settled after all", async () => {
    const { botReplies, post, stillOpen } = await pushedAgain();
    const [{ id } = { id: "" }] = stillOpen;
    const settled = [{ how: "fixed", id, note: "It saves one now." }];
    await post({ settled, stillOpen, version: 1 });
    expect(botReplies()).toEqual(["Fixed in 7c0de11. It saves one now."]);
  });

  it("still posts the result when GitHub refuses the reason", async () => {
    const { botReplies, post, pull } = await pushedAgain();
    pull.refusesReplies = true;
    const { answer } = await post();
    expect(answer?.error).toBeUndefined();
    expect(botReplies()).toEqual([]);
    expect(checksOf(pull).at(-1)).toMatchObject({
      commit: "7c0de11",
      conclusion: "failure",
    });
  });

  it("stays silent on a suggestion", async () => {
    const { botReplies, post, stillOpen } = await pushedAgain(weakTest);
    await post({ ...makeResult(), stillOpen });
    expect(botReplies()).toEqual([]);
  });
});
