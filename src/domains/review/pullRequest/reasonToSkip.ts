import type { PullRequest } from "./types.js";

/** `workflow_dispatch` names only a number, so the event's own checks are made again on what GitHub says. */
export function reasonToSkip(pullRequest: PullRequest): string | undefined {
  if (!pullRequest.hasHeadInThisRepository)
    return "The pull request is from a fork.";
  if (pullRequest.state === "closed") return "The pull request is closed.";
  if (pullRequest.isDraft) return "The pull request is a draft.";
  return undefined;
}
