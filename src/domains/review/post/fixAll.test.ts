import { describe, expect, it } from "bun:test";

import type { AnswerResult, ReviewResult } from "~/core/review/result.js";
import { readStateBlock } from "~/core/review/state.js";

import { makePullRequest } from "./pullRequest.testUtils.js";
import { makeResult, slowResult, weakTest } from "./results.testUtils.js";
import { checksOf, runPost, seen, tickFixAll } from "./runPost.testUtils.js";

const alsoWeak = { ...weakTest, title: "Nothing checks the second save" };
const file = "src/results.ts";

async function reviewed({
  refusesReviewers = [],
  result = makeResult(),
}: { refusesReviewers?: string[]; result?: ReviewResult } = {}) {
  const pull = {
    ...makePullRequest(),
    code: { [file]: "one\ntwo\n" } as Record<string, string>,
    refusesReviewers,
  };
  await runPost(pull, { ...result, findings: [weakTest, alsoWeak] });
  const { findings = [] } = readStateBlock(pull.comments[0]?.body ?? "") ?? {};
  const answers: AnswerResult = {
    answers: findings.map(({ id }, index) => ({
      action: "fix",
      edits: [
        { endLine: index + 1, file, replacement: "new", startLine: index + 1 },
      ],
      id,
      note: "Done.",
    })),
    version: 1,
  };
  return { answers, pull };
}

describe("Fix all", () => {
  it("fixes every suggestion in one commit, and has it reviewed", async () => {
    const { answers, pull } = await reviewed();
    expect(pull.comments[0]?.body).toContain("Fix all 2 suggestions");
    const run = tickFixAll(pull);
    await runPost(pull, answers, run);
    await runPost(pull, answers, run);
    await runPost(pull, answers, { ...run, reviewed: pull.head });
    expect(pull.commits.map(({ files }) => files)).toEqual([
      { [file]: "new\nnew\n" },
    ]);
    expect(pull.started).toEqual([{ "pull-request": "12" }]);
    const summary = seen(pull.comments[0]?.body);
    expect(summary).toContain("I’m fixing 2 suggestions now.");
    expect(summary).not.toContain("[x]");
    // The approval was for the commit before this one.
    expect(pull.reviews.at(-1)?.state).toBe("DISMISSED");
    expect(readStateBlock(pull.comments[0]?.body ?? "")?.fixPasses).toBe(0);
  });

  it("mentions no name that only the agent gave while it fixes", async () => {
    const { answers, pull } = await reviewed({
      refusesReviewers: ["stranger"],
      result: { ...slowResult, owners: ["stranger"] },
    });
    await runPost(pull, answers, tickFixAll(pull));
    expect(pull.commits).toHaveLength(1);
    expect(seen(pull.comments[0]?.body)).toStartWith(
      "### 👀 Waiting on a reviewer",
    );
  });

  it("does nothing when a stranger ticks the box", async () => {
    const { answers, pull } = await reviewed();
    const { writes } = await runPost(
      pull,
      answers,
      tickFixAll(pull, "stranger"),
    );
    expect(writes).toEqual([]);
  });

  it("empties the box, and passes as before, when nothing could be fixed", async () => {
    const { answers, pull } = await reviewed();
    pull.code = {};
    await runPost(pull, answers, tickFixAll(pull));
    expect(pull.commits).toEqual([]);
    expect(pull.comments[0]?.body).toContain("- [ ]");
    expect(checksOf(pull)[0]?.conclusion).toBe("success");
  });

  it("approves again when GitHub doesn't take the commit", async () => {
    const { answers, pull } = await reviewed();
    pull.refusesToCommit = true;
    const { answer } = await runPost(pull, answers, tickFixAll(pull));
    expect(answer?.error).toContain("contents: write");
    expect(pull.reviews.at(-1)?.state).toBe("APPROVED");
    expect(pull.comments[0]?.body).toContain("- [ ]");
  });
});
