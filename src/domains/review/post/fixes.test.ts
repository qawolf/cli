import { describe, expect, it } from "bun:test";

import { readStateBlock } from "~/core/review/state.js";

import { idIn, makeFixable, skillWith } from "./fixable.testUtils.js";
import type { makePullRequest } from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { checksOf, runPost, seen } from "./runPost.testUtils.js";

const alsoBroken = {
  ...twiceSaved,
  fix: {
    edits: [{ endLine: 2, file: "src/db.ts", replacement: "y", startLine: 2 }],
    kind: "edits" as const,
    summary: "Close it.",
  },
  line: 40,
  title: "The connection stays open",
};
const review = makeResult({ findings: [twiceSaved, alsoBroken] });
const stateOf = ({ comments }: ReturnType<typeof makePullRequest>) =>
  readStateBlock(comments[0]?.body ?? "");

describe("blocking findings it can fix", () => {
  it("are fixed in one commit, and that commit is reviewed", async () => {
    const pull = makeFixable();
    const { answer } = await runPost(pull, review);
    expect(answer).toBeUndefined();
    expect(pull.commits).toEqual([
      {
        files: { "src/db.ts": "x\ny\n" },
        message: {
          body: `- ${twiceSaved.title}: Save one result per run and flow.\n- ${alsoBroken.title}: Close it.`,
          headline: "Fix 2 review findings",
        },
      },
    ]);
    expect(pull.started).toEqual([{ "pull-request": "12" }]);
    expect(seen(pull.threads[0]?.body)).toEndWith(
      "I’m fixing this now: Save one result per run and flow.",
    );
    expect(pull.comments).toHaveLength(1);
    expect(seen(pull.comments[0]?.body)).toStartWith(
      "### ⏳ Fixing 2 blocking findings",
    );
    expect(checksOf(pull)).toMatchObject([
      { commit: "4e1c9d2", conclusion: "failure" },
    ]);
    expect(pull.reviews.some(({ state }) => state === "APPROVED")).toBe(false);
  });

  it("are fixed only once when the same job runs again", async () => {
    const pull = makeFixable();
    await runPost(pull, review);
    const { writes } = await runPost(pull, review);
    expect(writes).toEqual([]);
    expect(pull.commits).toHaveLength(1);
    expect(pull.started).toHaveLength(1);
  });

  it("count as fixed only once the next review says so", async () => {
    const pull = makeFixable();
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    expect(stateOf(pull)?.findings[0]?.status).toBe("open");
    const id = idIn(pull.threads[0]?.body);
    const settled = [{ how: "fixed" as const, id, note: "One result now." }];
    await runPost(pull, makeResult({ settled }), { reviewed: pull.head });
    expect(seen(pull.comments[0]?.body)).toMatch(
      /^### ✅ Passed, no reviewer needed\n\nI fixed \[A retried run saves the same result twice\]\(.*\) in f110000\./,
    );
    expect(checksOf(pull)[1]).toMatchObject({
      commit: "f110000",
      conclusion: "success",
    });
  });

  it("are left to the author after 2 commits", async () => {
    const pull = makeFixable();
    for (const title of ["One", "Two", "Three"]) {
      const edits = [
        { endLine: 1, file: "src/db.ts", replacement: title, startLine: 1 },
      ];
      const fix = { edits, kind: "edits" as const, summary: "Do it." };
      await runPost(
        pull,
        makeResult({ findings: [{ ...twiceSaved, fix, title }] }),
        { reviewed: pull.head },
      );
    }
    expect(pull.commits).toHaveLength(2);
    expect(pull.started).toHaveLength(2);
    expect(seen(pull.threads.at(-1)?.body)).toEndWith("To fix it: Do it.");
    expect(seen(pull.comments[0]?.body)).toStartWith(
      "### ❌ 3 blocking findings",
    );
  });

  it.each([
    ["with --no-fix", {}, { fix: false }],
    [
      "in a file that is always Slow",
      { skill: skillWith("always-slow: src/db.ts") },
      {},
    ],
  ])("are never fixed %s", async (_, change, options) => {
    const pull = { ...makeFixable(), ...change };
    await runPost(pull, review, options);
    expect([pull.commits, pull.started]).toEqual([[], []]);
    expect(seen(pull.threads[0]?.body)).toContain("To fix it: Save one");
    expect(checksOf(pull)[0]?.conclusion).toBe("failure");
  });

  it("don't stop at one with a bad edit", async () => {
    const pull = makeFixable();
    pull.code = { "src/db.ts": "a\n" };
    await runPost(pull, review);
    expect(pull.commits[0]?.files).toEqual({ "src/db.ts": "x\n" });
    expect(seen(pull.comments[0]?.body)).toStartWith(
      "### ⏳ Fixing 1 of 2 blocking findings",
    );
    expect(seen(pull.threads[1]?.body)).toEndWith("To fix it: Close it.");
  });
});

describe("a fix that GitHub doesn't take", () => {
  it("leaves a push by the author alone", async () => {
    const pull = makeFixable();
    pull.onCommit = () => (pull.head = "7c1f0aa".padEnd(40, "0"));
    const { answer } = await runPost(pull, review);
    expect(answer).toBeUndefined();
    expect([pull.commits, pull.started]).toEqual([[], []]);
    expect(stateOf(pull)?.fixPasses).toBe(0);
    expect(checksOf(pull).map(({ commit }) => commit)).toEqual(["4e1c9d2"]);
  });

  it("says that the findings are still open", async () => {
    const pull = makeFixable();
    pull.refusesToCommit = true;
    const { answer } = await runPost(pull, review);
    expect(answer?.error).toContain("contents: write");
    expect(seen(pull.comments[0]?.body)).toStartWith(
      "### ❌ 2 blocking findings",
    );
    expect(stateOf(pull)?.fixPasses).toBe(0);
    expect(pull.started).toEqual([]);
  });

  it("says when the review of the commit didn't start", async () => {
    const pull = makeFixable();
    pull.refusesToStart = true;
    const { answer } = await runPost(pull, review);
    expect(pull.commits).toHaveLength(1);
    expect(answer?.error).toContain("actions: write");
  });
});
