import { describe, expect, it } from "bun:test";

import {
  type FakePullRequest,
  makePullRequest,
} from "./pullRequest.testUtils.js";
import { makeResult, twiceSaved } from "./results.testUtils.js";
import { checksOf, runPost, seen } from "./runPost.testUtils.js";

const docs = {
  filename: "docs/results.md",
  patch: "@@ -1 +1,2 @@\n one\n+two",
  status: "modified",
};

async function reviewedThenWithout(files: FakePullRequest["files"]) {
  const pull = makePullRequest();
  await runPost(pull, makeResult({ findings: [twiceSaved] }));
  pull.files = files;
  return pull;
}

const newestCheckOf = (pull: FakePullRequest) => checksOf(pull)[0]?.conclusion;

describe("a finding on a file that the pull request no longer changes", () => {
  it("is resolved by the next review, and no longer blocks", async () => {
    const pull = await reviewedThenWithout([docs]);
    await runPost(pull, makeResult());
    const [thread] = pull.threads;
    expect(thread?.isResolved).toBe(true);
    expect(thread?.replies.map(({ body }) => seen(body))).toEqual([
      "OK, resolved. The pull request no longer changes this file.",
    ]);
    expect(newestCheckOf(pull)).toBe("success");
  });

  it("still blocks when the next review reports it again", async () => {
    const pull = await reviewedThenWithout([docs]);
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    expect(newestCheckOf(pull)).toBe("failure");
  });

  it("is posted again when the file is back with the same problem", async () => {
    const pull = await reviewedThenWithout([docs]);
    await runPost(pull, makeResult());
    pull.files = makePullRequest().files;
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    expect(pull.threads.map(({ isResolved }) => isResolved)).toEqual([
      true,
      false,
    ]);
    expect(newestCheckOf(pull)).toBe("failure");
  });
});

describe("a finding that stays open", () => {
  it("is on a file that was only renamed", async () => {
    const pull = await reviewedThenWithout([
      {
        filename: "src/saved.ts",
        previous_filename: twiceSaved.file,
        status: "renamed",
      },
    ]);
    await runPost(pull, makeResult());
    expect(newestCheckOf(pull)).toBe("failure");
  });

  it("was never on a changed file", async () => {
    const pull = makePullRequest();
    const elsewhere = { ...twiceSaved, file: "src/other.ts" };
    await runPost(pull, makeResult({ findings: [elsewhere] }));
    await runPost(pull, makeResult());
    expect(newestCheckOf(pull)).toBe("failure");
  });

  it("can't be looked up, because GitHub cut the list of files", async () => {
    const pull = await reviewedThenWithout(
      Array.from({ length: 3000 }, (_, index) => ({
        filename: `src/${String(index)}.ts`,
        status: "modified",
      })),
    );
    await runPost(pull, makeResult());
    expect(newestCheckOf(pull)).toBe("failure");
  });
});
