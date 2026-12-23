import { describe, expect, it } from "bun:test";

import {
  type FakePullRequest,
  makePullRequest,
} from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { checksOf, dispatchOf, replyTo, runPost } from "./runPost.testUtils.js";

const appSlug = "qa-wolf-code";
const queued = dispatchOf({ "queue-commit": "9ae0e00".padEnd(40, "0") });
const loginsOf = ({ comments }: FakePullRequest) =>
  comments.map(({ login }) => login);

describe("a repository with the QA Wolf Code app", () => {
  it("gets the review and the check from that app, and the approval from github-actions", async () => {
    const pull = makePullRequest();
    const { log } = await runPost(pull, makeResult(), { appSlug });
    expect(log).toContain("Posting as the QA Wolf Code app.");
    expect(loginsOf(pull)).toEqual(["qa-wolf-code[bot]"]);
    expect(checksOf(pull)).toMatchObject([
      { app: "qa-wolf-code", conclusion: "success" },
    ]);
    expect(pull.reviews.map(({ login, state }) => [login, state])).toEqual([
      ["github-actions[bot]", "APPROVED"],
    ]);
  });

  it("answers a reply to its own finding", async () => {
    const pull = makePullRequest();
    const findings = [twiceSaved];
    await runPost(pull, makeResult({ findings }), { appSlug });
    const [, id = ""] =
      /"id":"([^"]+)"/.exec(pull.comments[0]?.body ?? "") ?? [];
    await runPost(
      pull,
      {
        answers: [{ action: "settle", id, note: "Both are kept on purpose." }],
        version: 1,
      },
      { ...replyTo(pull, "We want both."), appSlug },
    );
    expect(pull.threads[0]?.isResolved).toBe(true);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
  });

  it.each(["qa-wolf", "github-actions"] as const)(
    "keeps one summary after %s posted the first one",
    async (before) => {
      const pull = makePullRequest();
      const findings = [twiceSaved];
      await runPost(
        pull,
        makeResult({ findings }),
        before === "qa-wolf" ? { appSlug: before } : { withApp: false },
      );
      await runPost(pull, makeResult({ findings }), { appSlug });
      expect(loginsOf(pull)).toEqual([`${before}[bot]`]);
      expect(pull.threads).toHaveLength(1);
    },
  );

  it("repeats that app's check in the merge queue", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult(), { appSlug });
    await runPost(pull, undefined, { appSlug, payload: queued });
    expect(checksOf(pull)[1]).toMatchObject({
      app: "qa-wolf-code",
      commit: "9ae0e00",
      conclusion: "success",
    });
  });

  it("believes the newest check when the repository changed apps", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    await runPost(pull, makeResult({ findings: [twiceSaved] }), { appSlug });
    await runPost(pull, undefined, { appSlug, payload: queued });
    expect(checksOf(pull).at(-1)).toMatchObject({
      commit: "9ae0e00",
      conclusion: "failure",
    });
  });
});
