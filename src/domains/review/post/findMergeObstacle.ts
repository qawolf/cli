import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { runsAfterMerge } from "~/core/review/autoMerge.js";
import {
  reviewCheckName,
  reviewWorkflowFileName,
} from "~/core/review/names.js";
import type { GitHubClient } from "~/shell/github/types.js";

import type { Merging } from "./readMerging.js";
import type { PostContext } from "./types.js";

const rulesSchema = z.object({
  parameters: z
    .object({
      required_status_checks: z
        .array(z.object({ context: z.string() }))
        .nullish(),
    })
    .nullish(),
});

const workflowsQuery = `query ($owner: String!, $name: String!, $workflows: String!) {
  repository(owner: $owner, name: $name) {
    workflows: object(expression: $workflows) {
      ... on Tree { entries { name object { ... on Blob { text } } } }
    }
  }
}`;
const workflowsSchema = z.object({
  repository: z.object({
    workflows: z
      .object({
        entries: z
          .array(
            z.object({
              name: z.string(),
              object: z.object({ text: z.string().nullish() }).nullish(),
            }),
          )
          .nullish(),
      })
      .nullish(),
  }),
});

async function isCheckRequired(
  github: GitHubClient,
  { repositoryPath }: PostContext,
  { branch, merging }: { branch: string; merging: Merging },
): Promise<boolean> {
  const classic =
    merging.pullRequest.baseRef?.refUpdateRule?.requiredStatusCheckContexts;
  if (classic?.includes(reviewCheckName)) return true;
  const rules = await github.list(rulesSchema, {
    path: `${repositoryPath}/rules/branches/${encodeURIComponent(branch)}`,
  });
  return (
    rules.type === "ok" &&
    rules.data.some(({ parameters }) =>
      parameters?.required_status_checks?.some(
        ({ context }) => context === reviewCheckName,
      ),
    )
  );
}

async function findSkippedWorkflows(
  github: GitHubClient,
  { links }: PostContext,
  branch: string,
) {
  const [owner, name] = links.repository.split("/");
  const answer = await github.graphql(workflowsSchema, workflowsQuery, {
    name,
    owner,
    workflows: `${branch}:.github/workflows`,
  });
  if (answer.type === "failed") return answer;
  const entries = answer.data.repository.workflows?.entries ?? [];
  const names = entries
    .filter(
      (entry) =>
        entry.name !== reviewWorkflowFileName &&
        /\.ya?ml$/.test(entry.name) &&
        runsAfterMerge(entry.object?.text ?? ""),
    )
    .map((entry) => entry.name);
  return { data: names, type: "ok" } as const;
}

export async function findMergeObstacle(
  github: GitHubClient,
  context: PostContext,
  {
    branch,
    merging,
    needsPerson,
  }: { branch: string; merging: Merging; needsPerson: boolean },
): Promise<string | undefined> {
  if (!merging.autoMergeAllowed) return reviewPostMessages.autoMergeNotAllowed;
  if (needsPerson && !merging.pullRequest.reviewDecision)
    return reviewPostMessages.autoMergeNeedsReview(branch);
  if (!(await isCheckRequired(github, context, { branch, merging })))
    return reviewPostMessages.autoMergeNeedsCheck(branch);
  if (context.clients.merge !== undefined) return undefined;
  const skipped = await findSkippedWorkflows(github, context, branch);
  if (skipped.type === "failed")
    return reviewPostMessages.autoMergeRefused(skipped.message);
  return skipped.data.length === 0
    ? undefined
    : reviewPostMessages.autoMergeNeedsToken(skipped.data);
}
