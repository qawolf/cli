import { describe, expect, it } from "bun:test";

import { lastReviewedCommit } from "./secondLook.js";
import { emptyReviewState } from "./state.js";

describe("lastReviewedCommit", () => {
  it("does not count a review that never got to a result", () => {
    const state = { ...emptyReviewState, reviewedCommit: "abc" };
    expect(lastReviewedCommit(state)).toBeUndefined();
    expect(lastReviewedCommit({ ...state, lane: "fast" })).toBe("abc");
  });
});
