import { z } from "zod";

import { reviewWorkflowFileName } from "~/core/review/names.js";
import type { GitHubAnswer, GitHubClient } from "~/shell/github/types.js";

/**
 * Starts the default branch's copy of the workflow for a pull request. GitHub
 * starts nothing by itself for what the workflow's own token pushed or opened.
 */
export async function startReview({
  github,
  pullRequest,
  repository,
}: {
  /** The client with the workflow's own token. It needs `actions: write`. */
  github: GitHubClient;
  pullRequest: number;
  repository: string;
}): Promise<GitHubAnswer<unknown>> {
  const found = await github.request(z.object({ default_branch: z.string() }), {
    path: `/repos/${repository}`,
  });
  if (found.type === "failed") return found;
  return github.request(z.unknown(), {
    body: {
      inputs: { "pull-request": String(pullRequest) },
      ref: found.data.default_branch,
    },
    method: "POST",
    path: `/repos/${repository}/actions/workflows/${reviewWorkflowFileName}/dispatches`,
  });
}
