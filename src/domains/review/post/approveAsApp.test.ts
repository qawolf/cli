import { describe, expect, it } from "bun:test";

import {
  type FakePullRequest,
  headSha,
  makePullRequest,
} from "./pullRequest.testUtils.js";
import { makeResult, slowResult } from "./results.testUtils.js";
import { checksOf, runPost, seen } from "./runPost.testUtils.js";

const approver = "qa-wolf-code";
const reviewsOf = ({ reviews }: FakePullRequest) =>
  reviews.map(({ login, state }) => [login, state]);

describe("an app whose approval GitHub counts", () => {
  it.each(["qa-wolf-code", "qa-wolf"] as const)(
    "approves once, while %s posts the rest",
    async (appSlug) => {
      const pull = makePullRequest();
      await runPost(pull, makeResult(), { appSlug, approver });
      await runPost(pull, makeResult(), { appSlug, approver });
      expect(reviewsOf(pull)).toEqual([["qa-wolf-code[bot]", "APPROVED"]]);
      expect(pull.comments[0]?.login).toBe(`${appSlug}[bot]`);
      expect(checksOf(pull)[0]?.app).toBe(appSlug);
    },
  );

  it.each([
    ["on the app's own pull request", 422],
    ["when the app made too many requests", 429],
  ])("leaves it to github-actions %s", async (_when, status) => {
    const pull = makePullRequest();
    pull.approvalRefusal = status;
    pull.refusesApprovalBy = ["qa-wolf-code[bot]"];
    const { answer, log } = await runPost(pull, makeResult(), { approver });
    expect(answer).toBeUndefined();
    expect(reviewsOf(pull)).toEqual([["github-actions[bot]", "APPROVED"]]);
    expect(log).not.toContain("refused the approval");
  });

  it("asks to run the job again when everyone who can approve is limited", async () => {
    const pull = makePullRequest();
    pull.approvalRefusal = 429;
    pull.refusesApprovalBy = ["qa-wolf-code[bot]", "github-actions[bot]"];
    const { answer } = await runPost(pull, makeResult(), { approver });
    expect(reviewsOf(pull)).toEqual([]);
    expect(answer?.error).toContain("approve the pull request");
  });

  it("says why a person has to approve when GitHub refuses both", async () => {
    const pull = makePullRequest();
    pull.refusesApprovalBy = ["qa-wolf-code[bot]", "github-actions[bot]"];
    const { log } = await runPost(pull, makeResult(), { approver });
    expect(reviewsOf(pull)).toEqual([]);
    expect(log).toContain("refused the approval by qa-wolf-code[bot]:");
    expect(log).toContain("; by github-actions[bot]:");
    expect(seen(pull.comments[0]?.body)).toContain(
      "### ✅ Passed, a person has to approve",
    );
  });

  it("approves again when the approval on the commit doesn't count anymore", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult(), { approver });
    await runPost(pull, makeResult());
    expect(reviewsOf(pull)).toEqual([
      ["qa-wolf-code[bot]", "APPROVED"],
      ["github-actions[bot]", "APPROVED"],
    ]);
  });

  it("takes its approval back when the pull request turns Slow", async () => {
    const pull = makePullRequest();
    await runPost(pull, makeResult(), { approver });
    pull.head = "5".repeat(40);
    await runPost(pull, slowResult, { approver, reviewed: pull.head });
    expect(pull.reviews[0]?.commit).toBe(headSha);
    expect(reviewsOf(pull)).toEqual([["qa-wolf-code[bot]", "DISMISSED"]]);
  });

  it("doesn't approve a second time when GitHub's answer is lost", async () => {
    const pull = makePullRequest();
    pull.losesApprovalAnswer = true;
    const { answer } = await runPost(pull, makeResult(), { approver });
    expect(reviewsOf(pull)).toEqual([["qa-wolf-code[bot]", "APPROVED"]]);
    expect(answer?.error).toContain("approve the pull request");
  });

  it.each(["github-actions[bot]", "qa-wolf[bot]", "qa-wolf-code[bot]"])(
    "takes an approval back where only %s may",
    async (allowed) => {
      const pull = makePullRequest();
      await runPost(pull, makeResult(), { approver });
      pull.refusesDismissalBy = [
        "github-actions[bot]",
        "qa-wolf[bot]",
        "qa-wolf-code[bot]",
      ].filter((login) => login !== allowed);
      await runPost(pull, slowResult, { approver });
      expect(reviewsOf(pull)).toEqual([["qa-wolf-code[bot]", "DISMISSED"]]);
    },
  );
});
