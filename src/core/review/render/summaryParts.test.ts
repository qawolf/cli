import { expect, it } from "bun:test";

import { renderDecisions } from "./summaryParts.js";
import type { SummaryDecision } from "./summaryView.js";

const links = {
  headSha: "4e1c9d2aaaa",
  pullRequest: 12,
  repository: "acme/shop",
  serverUrl: "https://github.com",
};
const comment = "https://github.com/acme/shop/pull/12#discussion_r";
const deferred: SummaryDecision = {
  commentId: 1,
  file: "src/results.ts",
  line: 39,
  needsAnswer: false,
  said: {
    by: "casey",
    commentId: 7,
    text: "> It saves twice.\n\n@jo later: [RUN-7](https://example.com/RUN-7) <!-- qawolf-code-review -->",
  },
  title: "A retried run saves the same result twice",
};

it("quotes the author's own words, and lets them ping, link or hide nothing", () => {
  const text = renderDecisions({ blocking: [], toDecide: [deferred] }, links);
  expect(text).toBe(
    `**Not fixed here.** Approve only if that’s OK:\n\n- [A retried run saves the same result twice](${comment}1): casey [said](${comment}7) “@\u200bjo later: RUN-7 &lt;!-- qawolf-code-review -->”`,
  );
});

it("waits with the list until nothing else blocks", () => {
  const { said: _, ...open } = deferred;
  expect(
    renderDecisions({ blocking: [open], toDecide: [deferred] }, links),
  ).toBeUndefined();
});
