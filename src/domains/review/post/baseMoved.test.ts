import { describe, expect, it } from "bun:test";

import type { AnswerResult } from "~/core/review/result.js";
import { readStateBlock } from "~/core/review/state.js";

import {
  type FakePullRequest,
  makePullRequest,
  mergeBase,
} from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved, weakTest } from "./results.testUtils.js";
import { replyTo, runPost, tickFixAll } from "./runPost.testUtils.js";

const otherBase = "0ddba5e".padEnd(40, "0");
const file = "src/results.ts";

const approvalsOf = ({ reviews }: FakePullRequest) =>
  reviews.filter(({ state }) => state === "APPROVED");

function moveBaseAfterFirstLook(pull: FakePullRequest) {
  const seen = [mergeBase];
  Object.defineProperty(pull, "mergeBase", {
    get: () => seen.shift() ?? otherBase,
  });
}

async function reviewed(finding: typeof twiceSaved) {
  const pull = makePullRequest();
  pull.code = { [file]: "one\ntwo\n" };
  await runPost(pull, makeResult({ findings: [finding] }));
  const state = readStateBlock(pull.comments[0]?.body ?? "");
  const id = state?.findings[0]?.id ?? "";
  const edits = [{ endLine: 1, file, replacement: "new", startLine: 1 }];
  const settle: AnswerResult = {
    answers: [{ action: "settle", id, note: "Both are kept on purpose." }],
    version: 1,
  };
  const fix: AnswerResult = {
    answers: [{ action: "fix", edits, id, note: "Done." }],
    version: 1,
  };
  return { fix, pull, settle };
}

describe("a base that changed while the run was on its way", () => {
  it("posts nothing of a review of the old change", async () => {
    const pull = makePullRequest();
    pull.mergeBase = otherBase;
    const { answer, writes } = await runPost(pull, makeResult());
    expect(answer).toBeUndefined();
    expect(writes).toEqual([]);
  });

  it("doesn't let a reply pass the new change", async () => {
    const { pull, settle } = await reviewed(twiceSaved);
    const reply = replyTo(pull, "We want both.");
    pull.mergeBase = otherBase;
    expect((await runPost(pull, settle, reply)).writes).toEqual([]);
  });

  it("doesn't fix suggestions in the new change", async () => {
    const { fix, pull } = await reviewed(weakTest);
    const tick = tickFixAll(pull);
    pull.mergeBase = otherBase;
    expect((await runPost(pull, fix, tick)).writes).toEqual([]);
  });

  it("leaves a reply to the new review when only the branch is another one", async () => {
    const { pull, settle } = await reviewed(twiceSaved);
    const reply = replyTo(pull, "We want both.");
    pull.base = "next";
    expect((await runPost(pull, settle, reply)).writes).toEqual([]);
  });
});

describe("a base that changes right before the approval", () => {
  it("doesn't approve or pass a review of the old change", async () => {
    const pull = makePullRequest();
    moveBaseAfterFirstLook(pull);
    await runPost(pull, makeResult());
    expect(approvalsOf(pull)).toEqual([]);
    expect(pull.checks).toEqual([]);
  });

  it("doesn't approve or pass after a reply", async () => {
    const { pull, settle } = await reviewed(twiceSaved);
    const reply = replyTo(pull, "We want both.");
    moveBaseAfterFirstLook(pull);
    await runPost(pull, settle, reply);
    expect(approvalsOf(pull)).toEqual([]);
    expect(pull.checks).toHaveLength(1);
  });

  it("doesn't push a fix", async () => {
    const { fix, pull } = await reviewed(weakTest);
    const tick = tickFixAll(pull);
    moveBaseAfterFirstLook(pull);
    await runPost(pull, fix, tick);
    expect(pull.commits).toEqual([]);
  });

  it("doesn't approve again when GitHub refuses the fix", async () => {
    const { fix, pull } = await reviewed(weakTest);
    const tick = tickFixAll(pull);
    pull.refusesToCommit = true;
    pull.onCommit = () => {
      pull.mergeBase = otherBase;
    };
    await runPost(pull, fix, tick);
    expect(approvalsOf(pull)).toEqual([]);
  });
});
