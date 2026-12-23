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

async function reviewedThen(
  change: Pick<FakePullRequest, "files" | "unchangedFiles">,
) {
  const pull = makePullRequest();
  await runPost(pull, makeResult({ findings: [twiceSaved] }));
  return Object.assign(pull, change);
}
const withoutTheFile = { files: [docs], unchangedFiles: [twiceSaved.file] };

const newestCheckOf = (pull: FakePullRequest) => checksOf(pull)[0]?.conclusion;

describe("a finding on a file that the pull request no longer changes", () => {
  it("is resolved by the next review, and no longer blocks", async () => {
    const pull = await reviewedThen(withoutTheFile);
    await runPost(pull, makeResult());
    const [thread] = pull.threads;
    expect(thread?.isResolved).toBe(true);
    expect(thread?.replies.map(({ body }) => seen(body))).toEqual([
      "OK, resolved. The pull request no longer changes this file.",
    ]);
    expect(newestCheckOf(pull)).toBe("success");
  });

  it("still blocks when the next review reports it again", async () => {
    const pull = await reviewedThen(withoutTheFile);
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    expect(newestCheckOf(pull)).toBe("failure");
  });

  it("is posted again when the file is back with the same problem", async () => {
    const pull = await reviewedThen(withoutTheFile);
    await runPost(pull, makeResult());
    Object.assign(pull, { files: makePullRequest().files, unchangedFiles: [] });
    await runPost(pull, makeResult({ findings: [twiceSaved] }));
    expect(pull.threads.map(({ isResolved }) => isResolved)).toEqual([
      true,
      false,
    ]);
    expect(newestCheckOf(pull)).toBe("failure");
  });
});

describe("a finding that stays open", () => {
  it.each([
    [
      "a file that was renamed",
      {
        filename: "src/saved.ts",
        previous_filename: twiceSaved.file,
        status: "renamed",
      },
    ],
    [
      "a new file that was renamed",
      { filename: "src/saved.ts", status: "added" },
    ],
    ["a file that only GitHub's list leaves out", docs],
  ])("is on %s", async (_, changed) => {
    const pull = await reviewedThen({ files: [changed], unchangedFiles: [] });
    await runPost(pull, makeResult());
    expect(newestCheckOf(pull)).toBe("failure");
  });

  it("was never on a changed line", async () => {
    const pull = makePullRequest();
    const elsewhere = { ...twiceSaved, file: "src/other.ts" };
    pull.unchangedFiles = [elsewhere.file];
    await runPost(pull, makeResult({ findings: [elsewhere] }));
    await runPost(pull, makeResult());
    expect(newestCheckOf(pull)).toBe("failure");
  });

  it("can't be compared, because no token can read the code", async () => {
    const pull = await reviewedThen(withoutTheFile);
    await runPost(pull, makeResult(), { withWorkflowToken: false });
    expect(newestCheckOf(pull)).toBe("failure");
  });
});
