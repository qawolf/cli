import { z } from "zod";

import type { GitHubAnswer } from "~/shell/github/types.js";

import type { PullRequest, PullRequestRef } from "./types.js";

/** Who GitHub shows for an account that was deleted. */
export const deletedAccount = "ghost";

const pullRequestSchema = z.object({
  additions: z.number(),
  auto_merge: z.unknown().optional(),
  base: z.object({ ref: z.string(), sha: z.string() }),
  body: z.string().nullish(),
  deletions: z.number(),
  draft: z.boolean().optional(),
  head: z.object({
    ref: z.string(),
    repo: z.object({ full_name: z.string() }).nullish(),
    sha: z.string(),
  }),
  labels: z.array(z.object({ name: z.string() })),
  merged: z.boolean(),
  number: z.number(),
  requested_reviewers: z
    .array(z.object({ login: z.string(), type: z.string() }))
    .default([]),
  requested_teams: z.array(z.object({ slug: z.string() })).default([]),
  state: z.enum(["open", "closed"]),
  title: z.string(),
  user: z.object({ login: z.string() }).nullish(),
});

export async function readPullRequest({
  github,
  number,
  repository,
}: PullRequestRef): Promise<GitHubAnswer<PullRequest>> {
  const answer = await github.request(pullRequestSchema, {
    path: `/repos/${repository}/pulls/${String(number)}`,
  });
  if (answer.type === "failed") return answer;
  const { data } = answer;
  return {
    data: {
      additions: data.additions,
      authorLogin: data.user?.login ?? deletedAccount,
      baseRef: data.base.ref,
      baseSha: data.base.sha,
      body: data.body ?? "",
      deletions: data.deletions,
      hasHeadInThisRepository:
        data.head.repo?.full_name.toLowerCase() === repository.toLowerCase(),
      headRef: data.head.ref,
      headSha: data.head.sha,
      isAutoMergeOn: Boolean(data.auto_merge),
      isDraft: data.draft ?? false,
      isMerged: data.merged,
      labels: data.labels.map(({ name }) => name),
      number: data.number,
      requestedPeople: data.requested_reviewers
        .filter(({ type }) => type !== "Bot")
        .map(({ login }) => login),
      requestedTeams: data.requested_teams.map(({ slug }) => slug),
      state: data.state,
      title: data.title,
    },
    type: "ok",
  };
}
