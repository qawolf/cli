import { describe, expect, it } from "bun:test";

import {
  type FakePullRequest,
  makePullRequest,
} from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { checksOf, replyTo, runPost } from "./runPost.testUtils.js";

const startOf = ({ checks }: FakePullRequest) => checks[0]?.body["started_at"];

describe("the check's start time", () => {
  it("is when the run's first job started, before the agent read anything", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    expect(startOf(pull)).toBe("2026-12-22T04:01:00Z");
    expect(checksOf(pull)).toHaveLength(1);
  });

  it("moves when the same commit is reviewed again", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult());
    pull.jobStarts = ["2026-12-22T05:00:00Z"];
    await runPost(pull, makeResult());
    expect(startOf(pull)).toBe("2026-12-22T05:00:00Z");
  });

  it("stays when a reply is answered, because the code is not read again", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    const [, id = ""] =
      /"id":"([^"]+)"/.exec(pull.comments[0]?.body ?? "") ?? [];
    pull.jobStarts = ["2026-12-22T05:00:00Z"];
    await runPost(
      pull,
      {
        answers: [{ action: "settle", id, note: "Both are kept on purpose." }],
        version: 1,
      },
      replyTo(pull, "We want both."),
    );
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
    expect(startOf(pull)).toBe("2026-12-22T04:01:00Z");
  });

  it("does not stop the review when GitHub won't say", async () => {
    const pull = makePullRequest();
    pull.jobStarts = [];
    const { answer, log } = await runPost(pull, makeResult());
    expect(answer).toBeUndefined();
    expect(log).toContain("Could not read when this review started");
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
  });
});
