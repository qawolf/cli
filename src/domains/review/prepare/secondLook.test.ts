import { afterEach, describe, expect, it } from "bun:test";

import { emptyReviewState, type FindingState } from "~/core/review/state.js";
import { makeTmpDirTracker } from "~/shell/tmpDir.testUtils.js";

import { makePullRequest } from "./prepare.testUtils.js";

const tmp = makeTmpDirTracker("qawolf-second-look-");
afterEach(() => tmp.cleanup());

const file = (filename: string) => ({
  additions: 1,
  deletions: 0,
  filename,
  patch: "@@ -1 +1,2 @@\n one\n+two",
  status: "modified",
});

async function promptAfter(
  pushed: ReturnType<typeof file>[],
  reviewedBefore: ReturnType<typeof file>[],
  filesNow = [file("src/a.ts")],
  findings: FindingState[] = [],
) {
  const { first, prepare } = await makePullRequest(await tmp.makeTmpDir());
  const compared = (files: object[]) => ({ body: { files, status: "ahead" } });
  const { read } = await prepare({
    handlers: {
      [`GET /repos/acme/shop/compare/0ld...${first}`]: compared(pushed),
      "GET /repos/acme/shop/compare/b...0ld": compared(reviewedBefore),
      "GET /repos/acme/shop/pulls/12/files": { body: filesNow },
    },
    state: {
      ...emptyReviewState,
      findings,
      lane: "fast",
      reviewedCommit: "0ld",
    },
  });
  return read("prompt.md");
}

const full = "# Review pull request";
const second = "# Look again at";

describe("what a push since the last review leads to", () => {
  it("is a full review when the push takes a file back out", async () => {
    const both = [file("src/a.ts"), file("src/b.ts")];
    expect(await promptAfter(both, both)).toContain(full);
    expect(await promptAfter([file("src/b.ts")], both)).toContain(full);
  });

  it("is a second look when the other files came with the base branch", async () => {
    const pushed = [file("src/a.ts"), file("src/from-main.ts")];
    expect(await promptAfter(pushed, [file("src/a.ts")])).toContain(second);
  });

  it("is a full review without the old finding when its file came with the base branch", async () => {
    const pushed = [file("src/a.ts")];
    const finding = {
      commentId: 9,
      file: "src/merged.ts",
      id: "3f2a9c01b7de",
      level: "blocking" as const,
      line: 1,
      status: "open" as const,
      title: "The total is wrong",
    };
    const prompt = await promptAfter(pushed, pushed, undefined, [finding]);
    expect(prompt).toContain(full);
    expect(prompt).not.toContain("open-findings.json");
  });

  it("is a full review when GitHub cut the list of changed files", async () => {
    const many = Array.from({ length: 3000 }, (_, index) =>
      file(`src/${String(index)}.ts`),
    );
    const pushed = [file("src/1.ts")];
    expect(await promptAfter(pushed, pushed, many)).toContain(full);
  });
});
