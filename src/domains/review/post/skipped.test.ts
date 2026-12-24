import { describe, expect, it } from "bun:test";

import { skippedResult } from "~/core/review/skipRules.js";

import { makePullRequest } from "./pullRequest.testUtils.js";
import { makeResult } from "./results.testUtils.js";
import { checksOf, dispatchOf, runPost } from "./runPost.testUtils.js";

function pullThatSkips(skip: string) {
  const pull = makePullRequest();
  pull.skill = `---\nname: code-review\nmetadata:\n  skip: "${skip}"\n---\n`;
  return pull;
}

describe("a pull request that the review skill skips", () => {
  it("gets a skipped check, and nothing else", async () => {
    const pull = pullThatSkips("casey:*");
    const { answer, writes } = await runPost(pull, skippedResult);
    expect(answer).toBeUndefined();
    expect(writes).toHaveLength(1);
    expect(checksOf(pull)).toMatchObject([
      {
        conclusion: "skipped",
        title: "Not reviewed, as your review skill says",
      },
    ]);
  });

  it("passes the merge queue", async () => {
    const pull = pullThatSkips("casey");
    await runPost(pull, skippedResult);
    const payload = dispatchOf({ "queue-commit": pull.queueCommit });
    await runPost(pull, undefined, { payload });
    expect(checksOf(pull).at(-1)).toMatchObject({ conclusion: "success" });
  });

  it("is reviewed in the merge queue once the skill no longer skips it", async () => {
    const pull = pullThatSkips("casey");
    await runPost(pull, skippedResult);
    pull.skill = pullThatSkips("renovate[bot]").skill;
    const payload = dispatchOf({ "queue-commit": pull.queueCommit });
    const { writes } = await runPost(pull, undefined, { payload });
    expect(checksOf(pull).at(-1)).toMatchObject({ conclusion: "failure" });
    expect(writes.map(({ path }) => path).join()).toContain("/dispatches");
  });

  it("isn't skipped because the agent's job says so", async () => {
    const pull = pullThatSkips("renovate[bot]");
    await runPost(pull, skippedResult);
    expect(checksOf(pull)).toMatchObject([{ conclusion: "failure" }]);
  });

  it("is reviewed when someone starts the review by hand", async () => {
    const pull = pullThatSkips("casey");
    await runPost(pull, makeResult());
    expect(checksOf(pull)).toMatchObject([{ conclusion: "success" }]);
  });
});
