import { describe, expect, it } from "bun:test";

import type { Finding } from "~/core/review/result.js";
import { readStateBlock } from "~/core/review/state.js";

import {
  type FakePullRequest,
  headSha,
  makePullRequest,
  mergeBase,
} from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved, weakTest } from "./results.testUtils.js";
import { checksOf, replyTo, runPost, seen } from "./runPost.testUtils.js";

const nextHead = "7c0de11".padEnd(40, "0");
const lastLook = { commit: headSha, mergeBase, settledSince: [] };
const stateOf = ({ comments }: FakePullRequest) =>
  readStateBlock(comments[0]?.body ?? "");
const newestCheck = (pull: FakePullRequest) => checksOf(pull).at(-1);

async function pushed(findings: Finding[] = [twiceSaved]) {
  const pull = makePullRequest();
  await runPost(pull, makeResult({ findings }), { fix: false });
  pull.head = nextHead;
  const id = stateOf(pull)?.findings[0]?.id ?? "";
  const post = (result: object, options: Parameters<typeof runPost>[2] = {}) =>
    runPost(pull, JSON.stringify(result), {
      fix: false,
      reviewed: nextHead,
      ...options,
    });
  const settled = [{ how: "fixed" as const, id, note: "It saves one now." }];
  return { id, post, pull, settled };
}

describe("a check of the open findings", () => {
  it("keeps the finding open, and says that the rest has no review yet", async () => {
    const { post, pull } = await pushed();
    const { answer } = await post({ settled: [], version: 1 });
    expect(answer?.error).toBeUndefined();
    expect(newestCheck(pull)).toMatchObject({
      commit: "7c0de11",
      conclusion: "failure",
      title: "1 blocking finding",
    });
    expect(seen(pull.comments[0]?.body)).toContain(
      "Checked these findings in 7c0de11.",
    );
    expect(pull.comments[0]?.body).not.toMatch(/\*\*(Fast|Slow):/);
    expect(pull.started).toEqual([]);
    expect(stateOf(pull)).toMatchObject({ lastLook, reviewedCommit: nextHead });
  });

  it("starts the look at the rest once the last one is fixed, and passes only after it", async () => {
    const { id, post, pull, settled } = await pushed();
    await post({ settled, version: 1 });
    expect(pull.threads[0]?.isResolved).toBe(true);
    expect(newestCheck(pull)).toMatchObject({
      conclusion: "failure",
      title: "Reviewing",
    });
    expect(pull.reviews.map(({ state }) => state)).not.toContain("APPROVED");
    expect(pull.started).toEqual([{ "pull-request": "12" }]);
    expect(stateOf(pull)?.lastLook).toEqual({
      ...lastLook,
      settledSince: [id],
    });

    await post(makeResult());
    expect(newestCheck(pull)?.conclusion).toBe("success");
    expect(stateOf(pull)?.lastLook).toBeUndefined();
  });

  it("posts a bug from a push in between once the last one is fixed", async () => {
    const { post, pull, settled } = await pushed();
    await post({ settled: [], version: 1 });
    const later = { ...twiceSaved, line: 40, title: "A total is lost" };
    await post(makeResult({ findings: [later], settled }));
    expect(pull.threads.map(({ isResolved }) => isResolved)).toEqual([
      true,
      false,
    ]);
    expect(newestCheck(pull)?.conclusion).toBe("failure");
    expect(stateOf(pull)?.lastLook).toBeUndefined();
  });

  it("starts the look at the rest when a reply settles the last one", async () => {
    const { id, post, pull } = await pushed();
    await post({ settled: [], version: 1 });
    const answers = [{ action: "settle", id, note: "Both are kept." }];
    await post({ answers, version: 1 }, replyTo(pull, "We want both."));
    expect(newestCheck(pull)?.conclusion).toBe("failure");
    expect(pull.started).toEqual([{ "pull-request": "12" }]);
  });

  it("starts the look when the job runs again after it couldn't", async () => {
    const { id, post, pull } = await pushed();
    await post({ settled: [], version: 1 });
    const answers = [{ action: "settle", id, note: "Both are kept." }];
    const reply = replyTo(pull, "We want both.");
    pull.refusesToStart = true;
    await post({ answers, version: 1 }, reply);
    expect(newestCheck(pull)?.title).toBe("Not reviewed");
    pull.refusesToStart = false;
    await post({ answers, version: 1 }, reply);
    expect(newestCheck(pull)?.title).toBe("Reviewing");
    expect(pull.started).toEqual([{ "pull-request": "12" }]);
    expect(pull.threads[0]?.replies).toHaveLength(2);
  });

  it("remembers what each check settled until the look at the rest", async () => {
    const other = { ...twiceSaved, line: 40, title: "A total is lost" };
    const { post, pull } = await pushed([twiceSaved, other]);
    const [first = "", second = ""] =
      stateOf(pull)?.findings.map(({ id }) => id) ?? [];
    const fixed = (id: string) => ({
      settled: [{ how: "fixed", id, note: "Done." }],
      version: 1,
    });
    await post(fixed(first));
    await post(fixed(second));
    expect(stateOf(pull)?.lastLook?.settledSince).toEqual([first, second]);
  });

  it("doesn't pass when GitHub refuses a fix while the rest has no review", async () => {
    const { post, pull } = await pushed([weakTest, twiceSaved]);
    const { findings = [] } = stateOf(pull) ?? {};
    const idOf = (level: Finding["level"]) =>
      findings.find((one) => one.level === level)?.id ?? "";
    const id = idOf("blocking");
    await post({
      settled: [{ how: "fixed", id, note: "Done." }],
      version: 1,
    });
    pull.code = { "src/results.ts": "line\n".repeat(40) };
    pull.refusesToCommit = true;
    const edit = {
      endLine: 40,
      file: "src/results.ts",
      replacement: "expect(results).toHaveLength(1);",
      startLine: 40,
    };
    const suggestion = idOf("suggestion");
    const answers = [
      { action: "fix", edits: [edit], id: suggestion, note: "Count them." },
    ];
    const { answer } = await post(
      { answers, version: 1 },
      { fix: true, ...replyTo(pull, "Please fix it.") },
    );
    expect(answer?.error).toContain("contents: write");
    const conclusions = pull.checks.map(({ body }) => body["conclusion"]);
    expect(conclusions).not.toContain("success");
    expect(newestCheck(pull)?.title).toBe("Reviewing");
    expect(pull.started).toHaveLength(2);
  });

  it("says that nothing was reviewed when the look can't start", async () => {
    const { post, pull, settled } = await pushed();
    pull.refusesToStart = true;
    const { answer } = await post({ settled, version: 1 });
    expect(answer?.error).toContain("actions: write");
    expect(newestCheck(pull)).toMatchObject({
      conclusion: "failure",
      title: "Not reviewed",
    });
  });

  it.each([
    ["no blocking finding was open", [weakTest], {}],
    ["it also names a new problem", [twiceSaved], { findings: [weakTest] }],
  ])("is not a review when %s", async (_, findings, extra) => {
    const { post, pull } = await pushed(findings);
    await post({ ...extra, settled: [], version: 1 });
    expect(newestCheck(pull)).toMatchObject({
      conclusion: "failure",
      title: "Not reviewed",
    });
  });
});
