import { describe, expect, it } from "bun:test";

import type { ChangedFile } from "./changedFile.js";
import { lastReviewedCommit, smallChangeSince } from "./secondLook.js";
import { emptyReviewState } from "./state.js";

const file = (path: string, additions: number): ChangedFile => ({
  additions,
  deletions: 0,
  patch: "",
  path,
  status: "modified",
});

describe("smallChangeSince", () => {
  it("takes 60 changed lines and refuses 61", () => {
    const inPullRequest = [file("a.ts", 200)];
    const since = (lines: number) =>
      smallChangeSince(
        { files: [file("a.ts", lines)], status: "ahead" },
        inPullRequest,
      );
    expect(since(60)?.files).toHaveLength(1);
    expect(since(61)).toBeUndefined();
  });

  it("keeps files that are not in the pull request apart, and doesn't count them", () => {
    const files = [file("a.ts", 5), file("from-main.ts", 900)];
    const changes = smallChangeSince({ files, status: "ahead" }, [
      file("a.ts", 20),
    ]);
    expect(changes?.files.map(({ path }) => path)).toEqual(["a.ts"]);
    expect(changes?.notInPullRequest.map(({ path }) => path)).toEqual([
      "from-main.ts",
    ]);
  });

  it("refuses a rebase, however small it looks", () => {
    expect(
      smallChangeSince({ files: [], status: "diverged" }, []),
    ).toBeUndefined();
  });

  it("refuses a comparison that GitHub cut short", () => {
    const files = Array.from({ length: 300 }, () => file("from-main.ts", 1));
    expect(smallChangeSince({ files, status: "ahead" }, [])).toBeUndefined();
  });
});

describe("lastReviewedCommit", () => {
  it("does not count a review that never got to a result", () => {
    const state = { ...emptyReviewState, reviewedCommit: "abc" };
    expect(lastReviewedCommit(state)).toBeUndefined();
    expect(lastReviewedCommit({ ...state, lane: "fast" })).toBe("abc");
  });
});
