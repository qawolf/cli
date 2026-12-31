import { describe, expect, it } from "bun:test";

import { fixAllMarker, pickTask } from "./task.js";

const repository = "acme/shop";
const person = { login: "jperl", type: "User" };
const bot = { login: "qa-wolf[bot]", type: "Bot" };

function pullRequestEvent(change: {
  action: string;
  draft?: boolean;
  from?: string | undefined;
}) {
  return {
    action: change.action,
    pull_request: {
      draft: change.draft ?? false,
      head: { repo: { full_name: change.from ?? repository } },
      number: 12,
    },
  };
}

function pick(eventName: string, payload: unknown) {
  return pickTask({ eventName, payload, repository });
}

describe("pickTask", () => {
  it("reviews a pull request, and learns from it when it closes", () => {
    expect(
      pick("pull_request_target", pullRequestEvent({ action: "opened" })),
    ).toEqual({
      isBaseChanged: false,
      isWholeReviewAskedFor: false,
      pullRequest: 12,
      type: "review",
    });
    expect(
      pick("pull_request_target", pullRequestEvent({ action: "closed" })),
    ).toEqual({ pullRequest: 12, type: "learn" });
  });

  it("skips drafts and forks", () => {
    expect(
      pick(
        "pull_request_target",
        pullRequestEvent({ action: "opened", draft: true }),
      ).type,
    ).toBe("skip");
    expect(
      pick(
        "pull_request_target",
        pullRequestEvent({ action: "opened", from: "stranger/shop" }),
      ).type,
    ).toBe("skip");
  });

  it("reviews again after the base branch changed, not after the text did", () => {
    const edited = pullRequestEvent({ action: "edited" });
    const pickEdited = (changes: unknown) =>
      pick("pull_request_target", { ...edited, changes }).type;
    expect(pickEdited({ base: { ref: { from: "main" } } })).toBe("review");
    expect(pickEdited({ body: { from: "Old" } })).toBe("skip");
    expect(pickEdited({ title: { from: "Old" } })).toBe("skip");
  });

  it("does not take another casing of the same repository for a fork", () => {
    const payload = pullRequestEvent({ action: "opened", from: "Acme/Shop" });
    expect(pick("pull_request_target", payload).type).toBe("review");
  });

  it("reviews again, or answers a reply, when the workflow starts itself", () => {
    expect(
      pick("workflow_dispatch", {
        inputs: { "comment-id": "", "pull-request": "12" },
      }),
    ).toEqual({
      isBaseChanged: false,
      isWholeReviewAskedFor: false,
      pullRequest: 12,
      type: "review",
    });
    expect(
      pick("workflow_dispatch", {
        inputs: { "comment-id": "99", "pull-request": "12" },
      }),
    ).toEqual({ commentId: 99, pullRequest: 12, type: "reply" });
  });

  it("reviews the whole pull request only when that is asked for", () => {
    const ask = (whole: string) =>
      pick("workflow_dispatch", {
        inputs: { "pull-request": "12", "whole-pull-request": whole },
      });
    expect(ask("true")).toMatchObject({ isWholeReviewAskedFor: true });
    expect(ask("false")).toMatchObject({ isWholeReviewAskedFor: false });
  });

  it("never acts on an event that runs the pull request's own workflow", () => {
    expect(pick("pull_request_review_comment", {}).type).toBe("skip");
    expect(pick("merge_group", {}).type).toBe("skip");
  });

  it("fixes the suggestions only when a person ticks the box in our summary", () => {
    const ticked = `- [x] ${fixAllMarker} Fix all`;
    const event = (sender: unknown, user: unknown, body: string) => ({
      action: "edited",
      comment: { body, id: 5, user },
      issue: { number: 12, pull_request: {} },
      sender,
    });
    expect(pick("issue_comment", event(person, bot, ticked))).toEqual({
      commentId: 5,
      pullRequest: 12,
      tickedBy: "jperl",
      type: "fix-all",
    });
    expect(pick("issue_comment", event(bot, bot, ticked)).type).toBe("skip");
    expect(pick("issue_comment", event(person, person, ticked)).type).toBe(
      "skip",
    );
    expect(
      pick("issue_comment", event(person, bot, `- [ ] ${fixAllMarker}`)).type,
    ).toBe("skip");
  });

  it("concludes again when the app marks a resolved thread in our summary", () => {
    const marked = "<!-- qawolf-code-review-waits-for-threads resolved:41 -->";
    const event = (sender: unknown, user: unknown, body: string) => ({
      action: "edited",
      comment: { body, id: 5, user },
      issue: { number: 12, pull_request: {} },
      sender,
    });
    expect(pick("issue_comment", event(bot, bot, marked))).toEqual({
      pullRequest: 12,
      type: "thread-resolved",
    });
    const unmarked = "<!-- qawolf-code-review-waits-for-threads -->";
    expect(pick("issue_comment", event(bot, bot, unmarked)).type).toBe("skip");
    expect(pick("issue_comment", event(person, bot, marked)).type).toBe("skip");
    expect(pick("issue_comment", event(bot, person, marked)).type).toBe("skip");
    const otherBot = { login: "other[bot]", type: "Bot" };
    expect(pick("issue_comment", event(otherBot, otherBot, marked)).type).toBe(
      "skip",
    );
  });

  it("takes the merge queue's commit from the workflow that started it", () => {
    const inputs = { "comment-id": "", "pull-request": "12" };
    const queueCommit = "a1".repeat(20);
    expect(
      pick("workflow_dispatch", {
        inputs: { ...inputs, "queue-commit": queueCommit },
      }),
    ).toEqual({ pullRequest: 12, queueCommit, type: "merge-queue" });
    expect(() =>
      pick("workflow_dispatch", { inputs: { ...inputs, "queue-commit": "x" } }),
    ).toThrow();
  });
});
