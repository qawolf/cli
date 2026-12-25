import { describe, expect, it } from "bun:test";

import { makePullRequest } from "./pullRequest.testUtils.js";
import { makeResult, slowResult, weakTest } from "./results.testUtils.js";
import { runPost, seen } from "./runPost.testUtils.js";

const stored = {
  file: ".agents/skills/code-review/SKILL.md",
  line: 12,
  needsPerson: true,
  rule: "Stored results",
  why: "It writes a result in a new way.",
};
const billing = {
  needsPerson: false,
  rule: "Billing",
  why: "It changes no price.",
};
const summaryOf = (pull: ReturnType<typeof makePullRequest>) =>
  seen(pull.comments[0]?.body);

describe("the evidence for the lane", () => {
  it("shows what each rule found", async () => {
    const pull = makePullRequest();
    await runPost(pull, { ...slowResult, evidence: [stored, billing] });
    expect(summaryOf(pull)).toContain("1 of 2 rules checked asks for a person");
    expect(summaryOf(pull)).toContain("It writes a result in a new way.");
    expect(summaryOf(pull)).toContain("It changes no price.");
  });

  it("stays when a later review of the same lane doesn't write it again", async () => {
    const pull = makePullRequest();
    await runPost(pull, { ...slowResult, evidence: [stored, billing] });
    await runPost(pull, slowResult);
    expect(summaryOf(pull)).toContain("It writes a result in a new way.");
  });

  it("lets a later review pick Fast only with evidence for it", async () => {
    const pull = makePullRequest();
    await runPost(pull, { ...slowResult, evidence: [stored, billing] });
    await runPost(pull, makeResult());
    expect(pull.labels).toEqual(["slow lane"]);
    await runPost(pull, makeResult({ evidence: [billing] }));
    expect(pull.labels).toEqual(["fast lane"]);
    expect(summaryOf(pull)).not.toContain("It writes a result in a new way.");
  });

  it("uses the new verdict when a retargeted review omits evidence", async () => {
    const pull = makePullRequest();
    await runPost(pull, { ...slowResult, evidence: [stored] });
    pull.base = "next";
    await runPost(pull, makeResult());
    expect(pull.labels).toEqual(["fast lane"]);
    expect(summaryOf(pull)).not.toContain(stored.why);
  });

  it("asks for a person when a rule does, even if the agent wrote Fast", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult({ evidence: [stored] }));
    expect(pull.labels).toEqual(["slow lane"]);
    expect(pull.reviews.some(({ state }) => state === "APPROVED")).toBe(false);
    expect(summaryOf(pull)).toContain(
      "**Slow:** it writes a result in a new way.",
    );
  });

  it("keeps the evidence that turned Fast into Slow", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult({ evidence: [stored] }));
    await runPost(pull, slowResult);
    expect(summaryOf(pull)).toContain("1 of 1 rule checked asks for a person");
  });

  it("links to the team's own list when a path on it decides the lane", async () => {
    const pull = makePullRequest();
    pull.tree = {
      ".agents/ours/code-review/SKILL.md": `---
metadata:
  always-slow: "/src/results.ts"
---`,
      ".agents/skills/code-review": { link: "../ours/code-review/" },
    };
    await runPost(pull, makeResult({ evidence: [billing] }));
    expect(summaryOf(pull)).toContain(
      "- 👀 **Always Slow** ([your review skill](https://github.com/acme/shop/blob/HEAD/.agents/ours/code-review/SKILL.md)): Your review skill always puts `/src/results.ts` here.",
    );
  });

  it("cites the built-in rule for a change to the linked skill", async () => {
    const pull = makePullRequest();
    const path = ".agents/ours/code-review/SKILL.md";
    pull.tree = {
      [path]: "# Review rules",
      ".agents/skills/code-review": { link: "../ours/code-review/" },
    };
    pull.files = [{ filename: path, status: "modified" }];
    await runPost(pull, makeResult());
    expect(pull.labels).toEqual(["slow lane"]);
    expect(summaryOf(pull)).toContain(
      "- 👀 **Built into this review:** It changes the rules this review follows.",
    );
  });

  it("explains a lane that this review decides itself", async () => {
    const pull = makePullRequest();
    pull.files = [{ filename: ".github/workflows/ci.yml", status: "modified" }];
    await runPost(pull, makeResult({ evidence: [billing] }));
    expect(summaryOf(pull)).toContain(
      "- 👀 **Built into this review:** It changes a workflow.",
    );
  });

  it("doesn't say that nothing was found while a suggestion is open", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult({ findings: [weakTest] }));
    expect(summaryOf(pull)).toContain("### ✅ Passed");
    expect(summaryOf(pull)).not.toContain("No bugs");
  });
});
