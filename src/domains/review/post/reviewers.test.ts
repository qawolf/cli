import { describe, expect, it } from "bun:test";

import { headSha, makePullRequest } from "./pullRequest.testUtils.js";
import { slowResult as slow } from "./results.testUtils.js";
import { runPost, seen } from "./runPost.testUtils.js";

const reviewBy = (login: string, state: string) => ({
  body: "",
  commit: headSha,
  id: 9,
  login,
  state,
});

describe("who a Slow review asks", () => {
  it("tries the owners the review named, then the next ones GitHub accepts", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @acme/runs";
    pull.history = ["casey", "dependabot[bot]", "riley"];
    pull.refusesReviewers = ["stranger", "acme/runs"];
    await runPost(pull, { ...slow, owners: ["casey", "stranger"] });
    expect(pull.requested).toEqual(["riley"]);
    expect(seen(pull.comments[0]?.body)).toContain(
      "They changed this code last.",
    );
  });

  it("says so when GitHub accepts nobody, and never mentions a name only the agent gave", async () => {
    const pull = makePullRequest();
    pull.refusesReviewers = ["stranger"];
    const { answer } = await runPost(pull, { ...slow, owners: ["stranger"] });
    expect(answer).toBeUndefined();
    const summary = seen(pull.comments[0]?.body);
    expect(summary).toStartWith("### 👀 Waiting on a reviewer");
    expect(summary).toContain(
      "GitHub didn’t let this review request the owner, so request a reviewer yourself.",
    );
    expect(summary).not.toContain("stranger");
  });

  it("asks the owner although someone else was asked, and then approved", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @runs-owner";
    pull.requested = ["riley"];
    await runPost(pull, slow);
    expect(pull.requested).toEqual(["riley", "runs-owner"]);
    expect(seen(pull.comments[0]?.body)).toStartWith(
      "### 👀 Waiting on @runs-owner",
    );
    pull.requested = ["runs-owner"];
    pull.reviews.push(reviewBy("riley", "APPROVED"));
    await runPost(pull, slow);
    expect(pull.requested).toEqual(["runs-owner"]);
    expect(seen(pull.comments[0]?.body)).toStartWith(
      "### ✅ Passed, approved by @riley",
    );
  });

  it("asks the owner when someone else approved first", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @runs-owner";
    pull.reviews.push(reviewBy("riley", "APPROVED"));
    await runPost(pull, slow);
    expect(pull.requested).toEqual(["runs-owner"]);
  });

  it("asks nobody else when an owner is asked already", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @runs-owner @riley";
    pull.requested = ["riley"];
    await runPost(pull, slow);
    expect(pull.requested).toEqual(["riley"]);
  });

  it("never asks an owner who reviewed again", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @runs-owner";
    pull.reviews.push(reviewBy("runs-owner", "COMMENTED"));
    await runPost(pull, slow);
    expect(pull.requested).toEqual([]);
  });

  it("never asks a team again after one of its people reviewed", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @acme/runs @runs-owner";
    pull.requestEvents.push({ by: "casey", handle: "acme/runs" });
    pull.reviews.push(reviewBy("riley", "COMMENTED"));
    await runPost(pull, slow);
    expect(pull.requested).toEqual([]);
  });

  it("asks the next owner after a person took the first one off", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @runs-owner @riley";
    await runPost(pull, slow);
    expect(pull.requested).toEqual(["runs-owner"]);
    pull.requested = [];
    await runPost(pull, slow);
    expect(pull.requested).toEqual(["riley"]);
  });

  it("keeps the owner it asked when a later commit changes more of someone else's code", async () => {
    const pull = makePullRequest();
    pull.codeowners = "/src/ @runs-owner\n/docs/ @riley";
    await runPost(pull, slow);
    pull.files.push(
      { filename: "docs/a.md", status: "modified" },
      { filename: "docs/b.md", status: "modified" },
    );
    await runPost(pull, slow);
    expect(pull.requested).toEqual(["runs-owner"]);
  });

  it("asks nobody on top of the author's choice when nobody owns the code", async () => {
    const pull = makePullRequest();
    pull.history = ["runs-owner"];
    pull.requested = ["riley"];
    await runPost(pull, slow);
    expect(pull.requested).toEqual(["riley"]);
    expect(seen(pull.comments[0]?.body)).toStartWith(
      "### 👀 Waiting on @riley",
    );
  });

  it("requests a team owner through the QA Wolf app proxy", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @acme/wizards";
    await runPost(pull, slow, { appSlug: "qa-wolf-code" });
    expect(pull.requested).toEqual(["acme/wizards"]);
    expect(pull.requestEvents).toEqual([
      { by: "qa-wolf-code[bot]", handle: "acme/wizards" },
    ]);
  });

  it("falls back to direct team reviewer requests when no QA Wolf app token is used", async () => {
    const pull = makePullRequest();
    pull.codeowners = "* @acme/wizards";
    await runPost(pull, slow, { withApp: false });
    expect(pull.requested).toEqual(["acme/wizards"]);
    expect(pull.requestEvents).toEqual([
      { by: "github-actions[bot]", handle: "acme/wizards" },
    ]);
  });
});
