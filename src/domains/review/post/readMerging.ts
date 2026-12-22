import { z } from "zod";

import type { GitHubAnswer, GitHubClient } from "~/shell/github/types.js";

import type { PostContext } from "./types.js";

const query = `query ($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    autoMergeAllowed
    viewerDefaultMergeMethod
    pullRequest(number: $number) {
      id
      reviewDecision
      autoMergeRequest { enabledBy { login } }
      baseRef { refUpdateRule { requiredStatusCheckContexts } }
    }
  }
}`;

export const autoMergeRequestSchema = z
  .object({ enabledBy: z.object({ login: z.string() }).nullish() })
  .nullish();

const answerSchema = z.object({
  repository: z.object({
    autoMergeAllowed: z.boolean(),
    pullRequest: z.object({
      autoMergeRequest: autoMergeRequestSchema,
      baseRef: z
        .object({
          refUpdateRule: z
            .object({
              requiredStatusCheckContexts: z
                .array(z.string().nullable())
                .nullish(),
            })
            .nullish(),
        })
        .nullish(),
      id: z.string(),
      reviewDecision: z.string().nullish(),
    }),
    viewerDefaultMergeMethod: z.string(),
  }),
});

export type Merging = z.infer<typeof answerSchema>["repository"];

export async function readMerging(
  github: GitHubClient,
  { links }: PostContext,
): Promise<GitHubAnswer<Merging>> {
  const [owner, name] = links.repository.split("/");
  const answer = await github.graphql(answerSchema, query, {
    name,
    number: links.pullRequest,
    owner,
  });
  return answer.type === "failed"
    ? answer
    : { data: answer.data.repository, type: "ok" };
}
