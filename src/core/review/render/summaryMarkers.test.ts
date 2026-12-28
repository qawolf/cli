import { expect, it } from "bun:test";

import { emptyReviewState } from "~/core/review/state.js";

import { renderSummary } from "./summary.js";

it("starts as ours, and says that it answers a request for a review", () => {
  const summary = renderSummary({
    links: {
      headSha: "4e1c9d2aaaa",
      pullRequest: 12,
      repository: "acme/shop",
      serverUrl: "https://github.com",
    },
    state: emptyReviewState,
    view: { type: "reviewing" },
  });
  expect(summary).toMatch(
    /^<!-- qawolf-code-review -->\n.+<!-- qawolf-code-review-answers-requests -->/s,
  );
});
