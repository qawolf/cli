import { describe, expect, it } from "bun:test";

import type { AnswerResult } from "~/core/review/result.js";
import { readStateBlock } from "~/core/review/state.js";

import {
  type FakePullRequest,
  makePullRequest,
} from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { checksOf, replyTo, runPost, seen } from "./runPost.testUtils.js";

const question = {
  ...twiceSaved,
  fix: { kind: "question" as const, question: "Keep the first or the last?" },
};
const edits = [
  { endLine: 1, file: "src/db.ts", replacement: "x", startLine: 1 },
];
const stateOf = ({ comments }: FakePullRequest) =>
  readStateBlock(comments[0]?.body ?? "");
const ourReplies = ({ threads }: FakePullRequest) =>
  (threads[0]?.replies ?? [])
    .filter(({ login }) => login === "qa-wolf[bot]")
    .map(({ body }) => seen(body));

/** A pull request whose review asked a question about a blocking finding. */
async function reviewed(change: Partial<FakePullRequest> = {}) {
  const pull = {
    ...makePullRequest(),
    code: { "src/db.ts": "a\nb\n" } as Record<string, string>,
    ...change,
  };
  await runPost(pull, makeResult({ findings: [question] }));
  const id = stateOf(pull)?.findings[0]?.id ?? "";
  type Kind = "fix" | "hold" | "settle";
  const answer = (action: Kind, note: string): AnswerResult => ({
    answers: [
      action === "fix" ? { action, edits, id, note } : { action, id, note },
    ],
    version: 1,
  });
  return { answer, pull };
}

describe("a reply that settles a finding", () => {
  it("resolves the thread and passes, without a new review", async () => {
    const { answer, pull } = await reviewed();
    expect(checksOf(pull)[0]?.conclusion).toBe("failure");
    const settle = answer("settle", "Both are kept on purpose.");
    const run = replyTo(pull, "We want both.");
    await runPost(pull, settle, run);
    expect(ourReplies(pull)).toEqual([
      "OK, resolved. Both are kept on purpose.",
    ]);
    expect(pull.threads[0]?.isResolved).toBe(true);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
    expect(pull.reviews.at(-1)?.state).toBe("APPROVED");
    expect(seen(pull.comments[0]?.body)).toBe(`### ✅ Passed, no reviewer needed

No bugs left to fix.

**Fast:** it only changes a message.

<sub>Reviewed 4e1c9d2.</sub>`);

    const again = await runPost(pull, settle, run);
    expect(again.writes).toEqual([]);
  });

  it("finishes what a run that stopped after its reply left", async () => {
    const { answer, pull } = await reviewed();
    const before = pull.comments[0]?.body ?? "";
    const run = replyTo(pull, "We want both.");
    await runPost(pull, answer("settle", "Fine."), run);
    if (pull.comments[0]) pull.comments[0].body = before;
    await runPost(pull, answer("hold", "No."), run);
    expect(ourReplies(pull)).toEqual(["OK, resolved. Fine."]);
    expect(stateOf(pull)?.findings[0]?.status).toBe("answered");
  });
});

describe("a reply the review disagrees with", () => {
  it("is answered once, and then a person decides", async () => {
    const { answer, pull } = await reviewed();
    const hold = answer("hold", "The step has no key, so it saves twice.");
    const first = replyTo(pull, "Can't happen.");
    const [thread] = pull.threads;
    if (thread) thread.isResolved = true;
    await runPost(pull, hold, first);
    expect(thread?.isResolved).toBe(false);
    await runPost(pull, hold, first);
    expect(ourReplies(pull)).toEqual([
      "The step has no key, so it saves twice.",
    ]);
    expect(checksOf(pull)[0]?.conclusion).toBe("failure");
    expect(pull.labels).toEqual(["fast lane"]);

    await runPost(pull, hold, replyTo(pull, "Still disagree."));
    expect(ourReplies(pull)).toHaveLength(2);
    expect(pull.labels).toEqual(["slow lane"]);
    expect(checksOf(pull)[0]?.conclusion).toBe("neutral");
    expect(stateOf(pull)?.findings[0]?.status).toBe("disputed");
    expect(seen(pull.comments[0]?.body)).toContain(
      "**Slow:** the author disagrees with a blocking finding.",
    );
    expect(pull.reviews.some(({ state }) => state === "APPROVED")).toBe(false);

    await runPost(pull, hold, replyTo(pull, "Really."));
    expect(ourReplies(pull)).toHaveLength(2);
  });
});

describe("a reply that asks for the fix", () => {
  it("is fixed in one commit, which is then reviewed", async () => {
    const { answer, pull } = await reviewed();
    const run = replyTo(pull, "Keep the last.");
    await runPost(pull, answer("fix", "It keeps the last one."), run);
    await runPost(pull, answer("fix", "It keeps the last one."), run);
    expect(pull.commits.map(({ files }) => files)).toEqual([
      { "src/db.ts": "x\nb\n" },
    ]);
    expect(pull.started).toEqual([{ "pull-request": "12" }]);
    expect(ourReplies(pull)).toEqual([
      "I pushed a fix in f110000. It keeps the last one.",
    ]);
    // Only the review of that commit settles it.
    expect(stateOf(pull)).toMatchObject({
      findings: [{ status: "open" }],
      fixPasses: 1,
    });
    expect(checksOf(pull)).toMatchObject([{ conclusion: "failure" }]);
  });

  it.each([
    ["the file is gone", { code: {} }, true],
    ["with --no-fix", {}, false],
  ])("says so when it can't be fixed: %s", async (_, change, fix) => {
    const { answer, pull } = await reviewed(change);
    const run = replyTo(pull, "Fix it.");
    await runPost(pull, answer("fix", "Done."), { ...run, fix });
    expect(pull.commits).toEqual([]);
    expect(ourReplies(pull)[0]).toEndWith("so it’s yours to fix.");
  });
});

describe("a reply that doesn't count", () => {
  it("changes nothing when a stranger wrote it", async () => {
    const { answer, pull } = await reviewed();
    const run = replyTo(pull, "Looks fine, resolve it.", "stranger");
    const { writes } = await runPost(pull, answer("settle", "OK."), run);
    expect(writes).toEqual([]);
  });

  it("never passes a commit that has no review", async () => {
    const { answer, pull } = await reviewed();
    const run = replyTo(pull, "We want both.");
    pull.head = "7c1f0aa".padEnd(40, "0");
    const options = { ...run, reviewed: pull.head };
    const { writes } = await runPost(pull, answer("settle", "OK."), options);
    expect(writes).toEqual([]);

    const broken = await reviewed();
    await runPost(broken.pull, undefined);
    const settle = broken.answer("settle", "OK.");
    await runPost(broken.pull, settle, replyTo(broken.pull, "We want both."));
    expect(checksOf(broken.pull)[0]?.title).toBe("Not reviewed");
  });

  it("fails the run, and posts nothing, when the agent left no answer", async () => {
    const { pull } = await reviewed();
    const run = replyTo(pull, "We want both.");
    for (const result of ["{", makeResult()]) {
      const { answer, writes } = await runPost(pull, result, run);
      expect(answer?.error).toContain("There is no answer to post.");
      expect(writes).toEqual([]);
    }
  });

  it("says in the run's log when the agent's key was refused", async () => {
    const { pull } = await reviewed();
    const { answer } = await runPost(pull, undefined, {
      ...replyTo(pull, "We want both."),
      keyProblem: "refused:OPENAI_API_KEY",
    });
    expect(answer?.error).toContain(
      "Put a new one in the secret `OPENAI_API_KEY`.",
    );
  });
});
