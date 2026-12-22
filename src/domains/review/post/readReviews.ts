import { z } from "zod";

import { reviewBotLogins } from "~/core/review/names.js";
import { approvalMarker } from "~/core/review/render/markers.js";
import type { PullRequestRef } from "~/domains/review/pullRequest/types.js";
import type { GitHubAnswer } from "~/shell/github/types.js";

const reviewSchema = z.object({
  body: z.string().nullish(),
  commit_id: z.string().nullish(),
  id: z.number(),
  state: z.string(),
  user: z.object({ login: z.string(), type: z.string() }).nullish(),
});

export type Review = z.infer<typeof reviewSchema>;

/** Every review on the pull request, the oldest first. */
export function readReviews({
  github,
  number,
  repository,
}: PullRequestRef): Promise<GitHubAnswer<Review[]>> {
  return github.list(reviewSchema, {
    path: `/repos/${repository}/pulls/${String(number)}/reviews`,
  });
}

/** The marker matters: other workflows also approve as `github-actions[bot]`. */
export function ourApprovals(reviews: readonly Review[]): Review[] {
  return reviews.filter(
    ({ body, state, user }) =>
      state === "APPROVED" &&
      reviewBotLogins.includes(user?.login ?? "") &&
      body?.startsWith(approvalMarker) === true,
  );
}

/** Reviews by people on the team. On a public repository anyone can leave one. */
export function teamReviews(
  reviews: readonly Review[],
  { author, canPush }: { author: string; canPush: ReadonlySet<string> },
): { commit: string; login: string; state: string }[] {
  return reviews.flatMap(({ commit_id, state, user }) =>
    user && user.login !== author && canPush.has(user.login)
      ? [{ commit: commit_id ?? "", login: user.login, state }]
      : [],
  );
}
