import { describe, expect, it } from "bun:test";

import {
  asksForReview,
  reviewAgainCommand,
  reviewRequestStarts,
} from "./reviewRequest.js";

const requests = [
  reviewAgainCommand,
  "@qawolf review",
  "@qawolf re-review",
  "@qawolf rereview please",
  "@QAWolf Review again, please!",
  "@qawolf review this pull request again.",
  "@qawolf review this PR\r\n",
];

describe("a comment that asks for a review", () => {
  it.each(requests)("is %j", (comment) => {
    expect(asksForReview(comment)).toBe(true);
  });

  it.each(requests)("starts the workflow's job too: %j", (comment) => {
    const text = comment.toLowerCase();
    expect(reviewRequestStarts.some((start) => text.startsWith(start))).toBe(
      true,
    );
  });

  it.each([
    "@qawolf what coverage do I have for this code?",
    "@qawolf review the flows that cover this",
    "@qawolf review again\n\nAnd add a flow for the checkout.",
    "@qawolf reviewers",
    "@qawolf-bot review again",
    "Can you review again, @qawolf?",
    "> @qawolf review again",
    "review again",
  ])("is not %j", (comment) => {
    expect(asksForReview(comment)).toBe(false);
  });
});
