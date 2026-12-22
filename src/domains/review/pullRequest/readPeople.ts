import { z } from "zod";

import type { GitHubAnswer } from "~/shell/github/types.js";

import type { PullRequestRef } from "./types.js";

const permissionSchema = z.object({ permission: z.string() });

/**
 * Which of these people can push. Only their replies count: on a public
 * repository, anyone can comment.
 */
export async function readWhoCanPush({
  github,
  logins,
  repository,
}: Pick<PullRequestRef, "github" | "repository"> & {
  logins: Iterable<string>;
}): Promise<GitHubAnswer<ReadonlySet<string>>> {
  const canPush = new Set<string>();
  for (const login of new Set(logins)) {
    const answer = await github.request(permissionSchema, {
      path: `/repos/${repository}/collaborators/${encodeURIComponent(login)}/permission`,
    });
    if (answer.type === "failed") {
      // GitHub answers 404 for an account that is gone.
      if (answer.status === 404) continue;
      return answer;
    }
    if (["admin", "write"].includes(answer.data.permission)) canPush.add(login);
  }
  return { data: canPush, type: "ok" };
}

export type PersonComment = { authorLogin: string; body: string };

const commentSchema = z.object({
  body: z.string().nullish(),
  user: z.object({ login: z.string(), type: z.string() }).nullish(),
});

/** What people wrote outside the threads: on the pull request, and with a review. */
export async function readPeoplesComments({
  github,
  number,
  repository,
}: PullRequestRef): Promise<GitHubAnswer<PersonComment[]>> {
  const comments: PersonComment[] = [];
  for (const path of [
    `/repos/${repository}/issues/${String(number)}/comments`,
    `/repos/${repository}/pulls/${String(number)}/reviews`,
  ]) {
    const answer = await github.list(commentSchema, { path });
    if (answer.type === "failed") return answer;
    for (const { body, user } of answer.data)
      if (user?.type === "User" && body?.trim())
        comments.push({ authorLogin: user.login, body });
  }
  return { data: comments, type: "ok" };
}
