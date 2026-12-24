import { describe, expect, it } from "bun:test";

import { reviewCheckName } from "~/core/review/names.js";
import type { Finding } from "~/core/review/result.js";
import { readStateBlock } from "~/core/review/state.js";

import {
  type FakePullRequest,
  makePullRequest,
  queueCommit,
} from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved, weakTest } from "./results.testUtils.js";
import {
  checksOf,
  dispatchOf,
  replyTo,
  runPost,
  seen,
} from "./runPost.testUtils.js";

const later = "Later, RUN-7 tracks it. Nothing runs this yet.";
const note = "Nothing calls it yet, and it saves twice once something does.";
const accepted = `OK, not in this pull request. A person decides if it can merge without the fix. ${note}`;
const stateOf = ({ comments }: FakePullRequest) =>
  readStateBlock(comments[0]?.body ?? "");
const ourReplies = ({ threads }: FakePullRequest) =>
  (threads[0]?.replies ?? [])
    .filter(({ login }) => login === "qa-wolf[bot]")
    .map(({ body }) => seen(body));

async function reviewed(
  finding: Finding = twiceSaved,
  change: Partial<FakePullRequest> = {},
) {
  const pull = { ...makePullRequest(), ...change };
  const run = (result: object, options: Parameters<typeof runPost>[2] = {}) =>
    runPost(pull, JSON.stringify(result), { fix: false, ...options });
  await run(makeResult({ findings: [finding] }));
  const id = stateOf(pull)?.findings[0]?.id ?? "";
  const defer = { answers: [{ action: "defer", id, note }], version: 1 };
  const deferred = makeResult({ settled: [{ how: "deferred", id, note }] });
  return { defer, deferred, id, pull, run };
}

function expectAPersonToDecide(pull: FakePullRequest) {
  expect(stateOf(pull)?.findings[0]?.status).toBe("deferred");
  expect(ourReplies(pull)).toEqual([accepted]);
  expect(pull.threads[0]?.isResolved).toBe(true);
  expect(checksOf(pull)).toMatchObject([{ conclusion: "neutral" }]);
  expect(pull.reviews.some(({ state }) => state === "APPROVED")).toBe(false);
  expect(pull.labels).toEqual(["slow lane"]);
  const summary = seen(pull.comments[0]?.body);
  expect(summary).toContain("the author leaves 1 blocking finding unfixed.");
  expect(summary).toContain(`casey [said](`);
  expect(summary).toContain(`“${later}”`);
}

describe("a blocking finding that the author fixes later", () => {
  it("goes to a person, with what the author said", async () => {
    const { defer, pull, run } = await reviewed();
    const reply = replyTo(pull, later);
    await run(defer, reply);
    expectAPersonToDecide(pull);
    const again = await run(defer, reply);
    expect(again.writes).toEqual([]);
  });

  it.each(["reply", "review"] as const)(
    "is said once when the run for a %s stopped right after it",
    async (kind) => {
      const { defer, deferred, pull, run } = await reviewed();
      const before = pull.comments[0]?.body ?? "";
      const reply = replyTo(pull, later);
      const post = () => (kind === "reply" ? run(defer, reply) : run(deferred));
      await post();
      if (pull.comments[0]) pull.comments[0].body = before;
      await post();
      expectAPersonToDecide(pull);
    },
  );

  it("isn't answered again when the author repeats it", async () => {
    const { defer, deferred, pull, run } = await reviewed();
    await run(defer, replyTo(pull, later));
    await run(defer, replyTo(pull, "As I said, later."));
    await run(deferred);
    expect(ourReplies(pull)).toEqual([accepted]);
  });

  it("stays blocking when nobody on the team said so", async () => {
    const { deferred, pull, run } = await reviewed();
    replyTo(pull, later, "stranger");
    await run(deferred);
    expect(stateOf(pull)?.findings[0]?.status).toBe("open");
    expect(checksOf(pull)).toMatchObject([{ conclusion: "failure" }]);
  });

  it("passes when the author then shows that it is wrong", async () => {
    const { defer, id, pull, run } = await reviewed();
    await run(defer, replyTo(pull, later));
    const answers = [{ action: "settle", id, note: "Both are kept." }];
    await run({ answers, version: 1 }, replyTo(pull, "We want both."));
    expect(stateOf(pull)?.findings[0]?.status).toBe("answered");
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
  });

  it("quotes the author when a review finds more than one reply", async () => {
    const { deferred, pull, run } = await reviewed();
    replyTo(pull, later);
    replyTo(pull, "Fine with me.", "riley");
    await run(deferred);
    expect(seen(pull.comments[0]?.body)).toContain(`“${later}”`);
  });

  it("quotes the reply that it answered, also when the author said something before", async () => {
    const { defer, pull, run } = await reviewed();
    replyTo(pull, "I fix it here.");
    await run(defer, replyTo(pull, "It can wait for RUN-7.", "riley"));
    expect(seen(pull.comments[0]?.body)).toContain(
      ") “It can wait for RUN-7.”",
    );
  });

  it("is still a person's decision after someone deletes the summary", async () => {
    const { defer, pull, run } = await reviewed();
    await run(defer, replyTo(pull, later));
    pull.comments = [];
    await run(makeResult());
    expectAPersonToDecide(pull);
  });

  it("is still a person's decision when the bot then turned down a fix", async () => {
    const { defer, id, pull, run } = await reviewed();
    await run(defer, replyTo(pull, later));
    const edit = {
      endLine: 1,
      file: "src/db.ts",
      replacement: "x",
      startLine: 1,
    };
    const answers = [
      { action: "fix", edits: [edit], id, note: "It saves one." },
    ];
    await run({ answers, version: 1 }, replyTo(pull, "Can you fix it?"));
    expect(ourReplies(pull).at(-1)).toContain("yours to fix");
    pull.comments = [];
    await run(makeResult());
    expect(stateOf(pull)?.findings[0]?.status).toBe("deferred");
    expect(checksOf(pull).at(-1)?.conclusion).toBe("neutral");
  });

  it("never merges by itself, whatever the team turned on", async () => {
    const { defer, pull, run } = await reviewed(twiceSaved, {
      requiredChecks: [reviewCheckName],
      skill: "---\nmetadata:\n  auto-merge: all\n---\n",
    });
    await run(defer, replyTo(pull, later));
    expect(pull.autoMergeBy).toBe("");
  });

  it("passes in the merge queue once a person let it in", async () => {
    const { defer, pull, run } = await reviewed();
    await run(defer, replyTo(pull, later));
    const payload = dispatchOf({ "queue-commit": queueCommit });
    await run({}, { payload });
    expect(checksOf(pull).at(-1)).toMatchObject({
      commit: queueCommit.slice(0, 7),
      conclusion: "success",
    });
  });

  it("passes again when a later push fixes it after all", async () => {
    const { defer, id, pull, run } = await reviewed();
    await run(defer, replyTo(pull, later));
    pull.head = "7c0de11".padEnd(40, "0");
    const settled = [{ how: "fixed" as const, id, note: "It saves one now." }];
    await run(makeResult({ settled }), { reviewed: pull.head });
    expect(checksOf(pull).at(-1)?.conclusion).toBe("success");
    expect(ourReplies(pull).at(-1)).toBe("Fixed in 7c0de11. It saves one now.");
  });
});

it.each([
  ["reply", "It’s a suggestion, so you decide."],
  ["review", note],
] as const)(
  "lets the author put off a suggestion in a %s",
  async (kind, why) => {
    const { defer, deferred, pull, run } = await reviewed(weakTest);
    const reply = replyTo(pull, "Not now.");
    await (kind === "reply" ? run(defer, reply) : run(deferred));
    expect(stateOf(pull)?.findings[0]?.status).toBe("answered");
    expect(ourReplies(pull)).toEqual([`OK, resolved. ${why}`]);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
  },
);
