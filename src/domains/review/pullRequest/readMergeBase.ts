import { z } from "zod";

import type { GitHubAnswer } from "~/shell/github/types.js";

import type { PullRequest, PullRequestRef } from "./types.js";

const mergeBaseSchema = z.object({
  merge_base_commit: z.object({ sha: z.string() }),
});

export async function readMergeBase(
  { github, repository }: Pick<PullRequestRef, "github" | "repository">,
  { baseSha, headSha }: Pick<PullRequest, "baseSha" | "headSha">,
): Promise<GitHubAnswer<string>> {
  const answer = await github.request(mergeBaseSchema, {
    path: `/repos/${repository}/compare/${baseSha}...${headSha}`,
  });
  return answer.type === "failed"
    ? answer
    : { data: answer.data.merge_base_commit.sha, type: "ok" };
}
