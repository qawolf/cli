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

  it("goes when a later review picks the other lane without any", async () => {
    const pull = makePullRequest();
    await runPost(pull, { ...slowResult, evidence: [stored, billing] });
    await runPost(pull, makeResult());
    expect(summaryOf(pull)).toContain("**Fast:**");
    expect(summaryOf(pull)).not.toContain("Evidence");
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
