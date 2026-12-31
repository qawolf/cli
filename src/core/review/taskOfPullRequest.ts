import { z } from "zod";

import { skip } from "./skipTask.js";
import type { ReviewTask } from "./task.js";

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

const baseChangeSchema = z.object({
  action: z.literal("edited"),
  changes: z.object({ base: z.object({}) }),
});

export const isBaseChange = (payload: unknown) =>
  baseChangeSchema.safeParse(payload).success;

export function taskOfPullRequest(
  payload: unknown,
  repository: string,
): ReviewTask {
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
