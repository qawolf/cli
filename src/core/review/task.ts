import { z } from "zod";

/** What one run of the workflow has to do. `prepare` and `post` both pick it from the event, so neither trusts the other. */
export type ReviewTask =
  | {
      isBaseChanged: boolean;
      isWholeReviewAskedFor: boolean;
      pullRequest: number;
      type: "review";
    }
  | { commentId: number; pullRequest: number; type: "reply" }
  | {
      /** The summary, and who ticked its box. */
      commentId: number;
      pullRequest: number;
      tickedBy: string;
      type: "fix-all";
    }
  | { pullRequest: number; type: "learn" }
  | { pullRequest: number; queueCommit: string; type: "merge-queue" }
  | { reason: string; type: "skip" };

export const fixAllMarker = "<!-- qawolf-code-review-fix-all -->";

export const isFixAllTicked = (summary: string) =>
  summary.includes(`- [x] ${fixAllMarker}`);

const userSchema = z.object({ login: z.string(), type: z.string() });
const pullRequestEventSchema = z.object({
  action: z.string(),
  pull_request: z.object({
    draft: z.boolean(),
    head: z.object({
      repo: z.object({ full_name: z.string() }).nullable(),
    }),
    number: z.number(),
  }),
});
const issueCommentEventSchema = z.object({
  action: z.string(),
  comment: z.object({ body: z.string(), id: z.number(), user: userSchema }),
  issue: z.object({ number: z.number(), pull_request: z.unknown() }),
  sender: userSchema,
});
export const wholeReviewInput = "whole-pull-request";
const numberInput = z.string().regex(/^\d+$/);
const dispatchEventSchema = z.object({
  inputs: z.object({
    "comment-id": z.union([numberInput, z.literal("")]).optional(),
    "pull-request": numberInput,
    "queue-commit": z
      .union([z.string().regex(/^[0-9a-f]{40}$/), z.literal("")])
      .optional(),
    [wholeReviewInput]: z.enum(["false", "true"]).optional(),
  }),
});

const skip = (reason: string): ReviewTask => ({ reason, type: "skip" });

const baseChangeSchema = z.object({
  action: z.literal("edited"),
  changes: z.object({ base: z.object({}) }),
});

export const isBaseChange = (payload: unknown) =>
  baseChangeSchema.safeParse(payload).success;

function taskOfPullRequest(payload: unknown, repository: string): ReviewTask {
  const { action, pull_request: pullRequest } =
    pullRequestEventSchema.parse(payload);
  const from = pullRequest.head.repo?.full_name.toLowerCase();
  if (from !== repository.toLowerCase())
    return skip("The pull request is from a fork.");
  if (action === "closed")
    return { pullRequest: pullRequest.number, type: "learn" };
  const isBaseChanged = isBaseChange(payload);
  if (action === "edited" && !isBaseChanged)
    return skip("Only the pull request's title or text changed.");
  if (pullRequest.draft) return skip("The pull request is a draft.");
  return {
    isBaseChanged,
    isWholeReviewAskedFor: false,
    pullRequest: pullRequest.number,
    type: "review",
  };
}

function taskOfIssueComment(payload: unknown): ReviewTask {
  const { action, comment, issue, sender } =
    issueCommentEventSchema.parse(payload);
  if (issue.pull_request === undefined)
    return skip("The comment is on an issue, not a pull request.");
  // Our own edits of the summary would start the workflow again and again.
  if (sender.type === "Bot") return skip("A bot wrote the comment.");
  return action === "edited" &&
    comment.user.type === "Bot" &&
    isFixAllTicked(comment.body)
    ? {
        commentId: comment.id,
        pullRequest: issue.number,
        tickedBy: sender.login,
        type: "fix-all",
      }
    : skip("The comment asks for nothing.");
}

/**
 * A reply to an inline comment and a commit in the merge queue arrive here too.
 * For those two events GitHub runs the pull request's own copy of the workflow,
 * so that copy only starts the default branch's copy.
 */
function taskOfDispatch(payload: unknown): ReviewTask {
  const { inputs } = dispatchEventSchema.parse(payload);
  const pullRequest = Number(inputs["pull-request"]);
  const commentId = Number(inputs["comment-id"] ?? "");
  const queueCommit = inputs["queue-commit"];
  if (queueCommit) return { pullRequest, queueCommit, type: "merge-queue" };
  return commentId > 0
    ? { commentId, pullRequest, type: "reply" }
    : {
        isBaseChanged: false,
        isWholeReviewAskedFor: inputs[wholeReviewInput] === "true",
        pullRequest,
        type: "review",
      };
}

/** Throws when GitHub's payload has another shape, so a change on their side is loud. */
export function pickTask({
  eventName,
  payload,
  repository,
}: {
  eventName: string;
  payload: unknown;
  /** `owner/name` */
  repository: string;
}): ReviewTask {
  switch (eventName) {
    case "pull_request_target":
      return taskOfPullRequest(payload, repository);
    case "issue_comment":
      return taskOfIssueComment(payload);
    case "workflow_dispatch":
      return taskOfDispatch(payload);
    default:
      return skip(`The review does nothing on ${eventName}.`);
  }
}
