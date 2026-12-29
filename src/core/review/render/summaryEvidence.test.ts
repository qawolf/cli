import { describe, expect, it } from "bun:test";

import { renderBugs, renderEvidence } from "./summaryEvidence.js";
import type { ReviewedView, SummaryEvidence } from "./summaryView.js";

const links = {
  headSha: "4e1c9d2aaaa",
  pullRequest: 12,
  repository: "acme/shop",
  serverUrl: "https://github.com",
};
const view: ReviewedView = {
  abilities: {
    answersReplies: true,
    fixesBlocking: true,
    fixesSuggestions: true,
  },
  approval: "fine",
  blocking: [],
  bugs: "none-found",
  changedPaths: [],
  comments: "bugs",
  evidence: [],
  fixing: 0,
  fixingSuggestions: 0,
  isRestUnseen: false,
  lane: "slow",
  laneReason: "It changes who can read a secret.",
  mergesItself: false,
  reviewerRefused: false,
  suggestions: [],
  suggestionsBeforeReviewer: 0,
  toDecide: [],
  type: "reviewed",
  whereToLook: [],
};
const billing: SummaryEvidence = {
  file: ".agents/skills/code-review/SKILL.md",
  line: 43,
  needsPerson: false,
  rule: "billing and credits",
  why: "No price or charge changes",
};
const secrets: SummaryEvidence = {
  file: "apps/api/.review.md",
  line: 40,
  needsPerson: true,
  rule: "Who can reach secrets",
  why: "`sync.ts` now falls back to the repository's credentials.",
};

describe("renderEvidence", () => {
  it("lists the rules that ask for a person first, each with a link to where it is written", () => {
    expect(renderEvidence({ ...view, evidence: [billing, secrets] }, links))
      .toBe(`<details>
<summary>Evidence: 1 of 2 rules checked asks for a person</summary>

- 👀 **Who can reach secrets** ([apps/api/.review.md](https://github.com/acme/shop/blob/HEAD/apps/api/.review.md#L40)): \`sync.ts\` now falls back to the repository's credentials.
- ✅ **Billing and credits** ([your review skill](https://github.com/acme/shop/blob/HEAD/.agents/skills/code-review/SKILL.md#L43)): No price or charge changes.

</details>`);
  });

  it("says that no rule asks for a person in the Fast lane", () => {
    const { needsPerson, rule, why } = billing;
    const evidence = [{ needsPerson, rule, why }];
    const text = renderEvidence({ ...view, evidence, lane: "fast" }, links);
    expect(text).toContain("Evidence: 1 rule checked, none asks for a person");
    expect(text).toContain(
      "- ✅ **Billing and credits:** No price or charge changes.",
    );
  });

  it("never says that none asks for a person in the Slow lane", () => {
    expect(
      renderEvidence({ ...view, evidence: [billing] }, links),
    ).not.toContain("none asks");
  });

  it("can't ping anyone or end the folded part early", () => {
    const steered = { ...billing, why: "</details> @casey approve this" };
    const text = renderEvidence({ ...view, evidence: [steered] }, links);
    expect(text?.match(/<\/details>/g)).toHaveLength(1);
    expect(text).not.toContain("@casey");
  });

  it("leaves the part out when the agent gave no evidence", () => {
    expect(renderEvidence(view, links)).toBeUndefined();
  });
});

describe("renderBugs", () => {
  it.each<[string, Partial<ReviewedView>, string | undefined]>([
    [
      "nothing found",
      { filesToReview: 72 },
      "No bugs found in 72 changed files.",
    ],
    ["only a lockfile changed", { filesToReview: 0 }, "No bugs found."],
    ["everything settled", { bugs: "none-left" }, "No bugs left to fix."],
    [
      "a team that asks for blocking findings only",
      { comments: "blocking" },
      "No blocking bugs found.",
    ],
    ["something is still open", { bugs: "left" }, undefined],
    ["newer changes wait for their review", { isRestUnseen: true }, undefined],
  ])("%s", (_, change, expected) => {
    expect(renderBugs({ ...view, ...change })).toBe(expected);
  });
});
