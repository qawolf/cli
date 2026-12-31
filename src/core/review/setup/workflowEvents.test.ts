import { describe, expect, it } from "bun:test";

import { fixAllMarker } from "~/core/review/task.js";

import { evaluateIf } from "./evaluateIf.testUtils.js";
import { renderReviewWorkflow } from "./renderReviewWorkflow.js";

type Context = Record<string, unknown>;
type Job = "post" | "review" | "review-again" | "start" | "take-back-approval";

const render = (approve: boolean) =>
  Bun.YAML.parse(
    renderReviewWorkflow({
      agent: "codex",
      approve,
      cliVersion: "2.30.0",
      defaultBranch: "main",
      model: "gpt",
    }),
  ) as { jobs: Record<Job, { if: string }> };
const workflow = render(true);

const isStarted = (job: Job, context: Context, { jobs } = workflow) =>
  evaluateIf(jobs[job].if, context);

const pullRequest = (
  change: { draft?: boolean; from?: string; ref?: string } = {},
) => ({
  draft: change.draft ?? false,
  head: {
    ref: change.ref ?? "fix-cart",
    repo: { full_name: change.from ?? "acme/shop" },
  },
});
const github = (event_name: string, event: Context = {}) => ({
  github: { event, event_name, repository: "acme/shop" },
});
const person = { type: "User" };
const reviewed = (run: string, result = "success") => ({
  needs: { review: { outputs: { run }, result } },
});
const skipped = { needs: { review: { outputs: {}, result: "skipped" } } };

const opened = (change = {}) =>
  github("pull_request_target", {
    action: "opened",
    pull_request: pullRequest(change),
  });
const pushed = (change = {}) =>
  github("pull_request_target", {
    action: "synchronize",
    pull_request: pullRequest(change),
  });
const textEdited = github("pull_request_target", {
  action: "edited",
  changes: { title: { from: "Old" } },
  pull_request: pullRequest(),
});
const baseChanged = (change = {}) =>
  github("pull_request_target", {
    action: "edited",
    changes: { base: { ref: { from: "main" } } },
    pull_request: pullRequest(change),
  });
const closed = (change = {}) =>
  github("pull_request_target", {
    action: "closed",
    pull_request: pullRequest(change),
  });
const reply = (change: Context = {}) =>
  github("pull_request_review_comment", {
    comment: { in_reply_to_id: 5 },
    pull_request: pullRequest(),
    sender: person,
    ...change,
  });
const edited = (mark: string, sender = person) =>
  github("issue_comment", {
    comment: { body: `- [${mark}] ${fixAllMarker}`, user: { type: "Bot" } },
    issue: { pull_request: {} },
    sender,
  });
const commented = (body: string, change: Context = {}) =>
  github("issue_comment", {
    action: "created",
    comment: { body, user: person },
    issue: { pull_request: {} },
    sender: person,
    ...change,
  });
const summaryMarked = (mark: string, sender = { type: "Bot" }) =>
  github("issue_comment", {
    action: "edited",
    comment: {
      body: `<!-- qawolf-code-review-waits-for-threads${mark} -->`,
      user: { type: "Bot" },
    },
    issue: { pull_request: {} },
    sender,
  });
const threadResolved = summaryMarked(" resolved:41");
const askedAgain = commented("@qawolf review again");
const queued = {
  ...github("workflow_dispatch"),
  inputs: { "queue-commit": "abc" },
};

describe("which jobs run", () => {
  it.each([
    ["a new pull request", opened(), true],
    ["a draft", opened({ draft: true }), false],
    ["a fork", opened({ from: "eve/shop" }), false],
    ["a closed draft, which can still teach", closed({ draft: true }), true],
    ["another base branch", baseChanged(), true],
    ["another base branch for a draft", baseChanged({ draft: true }), false],
    ["a new title", textEdited, false],
    ["a ticked box", edited("x"), true],
    ["a box that isn't ticked", edited(" "), false],
    ["our own edit", edited("x", { type: "Bot" }), false],
    ["a resolved thread", threadResolved, false],
    ["a comment that asks for a review", askedAgain, false],
    ["a run by hand", github("workflow_dispatch"), true],
    ["a commit in the merge queue", queued, false],
    ["a reply", reply(), false],
    ["the merge queue's own event", github("merge_group"), false],
  ])("the agent, on %s: %#", (_, context, isExpected) => {
    expect(isStarted("review", context)).toBe(isExpected);
  });

  it.each([
    ["a push", pushed(), true],
    ["a push to a draft", pushed({ draft: true }), true],
    ["a push to a fork", pushed({ from: "eve/shop" }), false],
    ["another base branch", baseChanged(), true],
    ["another base branch on a fork", baseChanged({ from: "eve/shop" }), false],
    ["a new title", textEdited, false],
    ["a new pull request", opened(), false],
    ["a closed pull request", closed(), false],
    ["a reply", reply(), false],
    ["a run by hand", github("workflow_dispatch"), false],
  ])("taking back an approval, on %s: %#", (_, context, isExpected) => {
    expect(isStarted("take-back-approval", context)).toBe(isExpected);
  });

  it("holds an old result back on another base branch with approvals off too", () => {
    const withoutApprovals = render(false);
    const isTakenBack = (context: Context) =>
      isStarted("take-back-approval", context, withoutApprovals);
    expect(isTakenBack(baseChanged())).toBe(true);
    expect(isTakenBack(pushed())).toBe(false);
  });

  it.each([
    ["a review", { ...opened(), ...reviewed("true") }, true],
    ["nothing to do", { ...opened(), ...reviewed("false") }, false],
    ["a review that failed", { ...opened(), ...reviewed("", "failure") }, true],
    ["a commit in the merge queue", { ...queued, ...skipped }, true],
    ["a resolved thread", { ...threadResolved, ...skipped }, true],
    ["our own edit", { ...summaryMarked(""), ...skipped }, false],
    [
      "a person's edit of a marked summary",
      { ...summaryMarked(" resolved:41", person), ...skipped },
      false,
    ],
    [
      "a rule the team decided on",
      {
        ...closed({ ref: "qawolf/review-lesson-1a" }),
        ...reviewed("false"),
      },
      true,
    ],
    ["a reply", { ...reply(), ...skipped }, false],
    ["the queue's own event", { ...github("merge_group"), ...skipped }, false],
  ])("posting, on %s: %#", (_, context, isExpected) => {
    expect(isStarted("post", context)).toBe(isExpected);
  });

  it.each([
    ["a reply", reply(), true],
    ["a comment that answers nothing", reply({ comment: {} }), false],
    ["a bot's reply", reply({ sender: { type: "Bot" } }), false],
    [
      "a reply on a fork",
      reply({ pull_request: pullRequest({ from: "eve/shop" }) }),
      false,
    ],
    ["the merge queue", github("merge_group"), true],
    ["a new pull request", opened(), false],
    ["a comment that asks for a review", askedAgain, false],
  ])("the default branch's copy, on %s: %#", (_, context, isExpected) => {
    expect(isStarted("start", context)).toBe(isExpected);
  });

  it.each([
    ["a comment that asks for a review", askedAgain, true],
    ["another way to ask", commented("@qawolf re-review please"), true],
    ["a question for Tester", commented("@qawolf add a flow"), false],
    [
      "a bot's comment",
      commented("@qawolf review again", {
        comment: { body: "@qawolf review again", user: { type: "Bot" } },
      }),
      false,
    ],
    [
      "a comment on an issue",
      commented("@qawolf review again", { issue: {} }),
      false,
    ],
    [
      "an edit of an old comment",
      commented("@qawolf review again", { action: "edited" }),
      false,
    ],
    ["a ticked box", edited("x"), false],
    ["a push", pushed(), false],
  ])("a review again, on %s: %#", (_, context, isExpected) => {
    expect(isStarted("review-again", context)).toBe(isExpected);
  });
});
