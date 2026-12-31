import { z } from "zod";

import { reviewBotLogins } from "~/core/review/names.js";
import { summaryMarker } from "~/core/review/render/markers.js";
import { readStateBlock, type ReviewState } from "~/core/review/state.js";
import type { GitHubAnswer } from "~/shell/github/types.js";

import type { PullRequestRef } from "./types.js";

const commentSchema = z.object({
  body: z.string().nullish(),
  id: z.number(),
  user: z.object({ login: z.string(), type: z.string() }).nullish(),
});

/** The one comment the review keeps up to date on a pull request. */
export type Summary = {
  authorLogin: string | undefined;
  body: string;
  commentId: number;
  /** Undefined when the hidden block is missing or broken. */
  state: ReviewState | undefined;
};

type WrittenComment = Pick<z.infer<typeof commentSchema>, "body" | "user">;

/**
 * Anyone can paste our hidden text into a comment, so only a comment that our
 * own bot wrote and that starts with our marker counts. The app's comes before
 * one by `github-actions`, because any workflow can post as that.
 */
export function findSummary<Comment extends WrittenComment>(
  comments: readonly Comment[],
): Comment | undefined {
  return reviewBotLogins
    .map((login) =>
      comments.findLast(
        ({ body, user }) =>
          user?.type === "Bot" &&
          user.login === login &&
          body?.startsWith(summaryMarker) === true,
      ),
    )
    .find((comment) => comment !== undefined);
}

export async function readSummary({
  github,
  number,
  repository,
}: PullRequestRef): Promise<GitHubAnswer<Summary | undefined>> {
  const answer = await github.list(commentSchema, {
    path: `/repos/${repository}/issues/${String(number)}/comments`,
  });
  if (answer.type === "failed") return answer;
  const ours = findSummary(answer.data);
  if (!ours?.body) return { data: undefined, type: "ok" };
  return {
    data: {
      authorLogin: ours.user?.login,
      body: ours.body,
      commentId: ours.id,
      state: readStateBlock(ours.body),
    },
    type: "ok",
  };
}
