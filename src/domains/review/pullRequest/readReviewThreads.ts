import { z } from "zod";

import type { GitHubAnswer } from "~/shell/github/types.js";

import { deletedAccount } from "./readPullRequest.js";
import type {
  PullRequestRef,
  ReviewThread,
  ReviewThreadComment,
} from "./types.js";

// `databaseId` is a 32-bit number that newer comments no longer fit in.
const threadsQuery = `
  query ReviewThreads($owner: String!, $name: String!, $number: Int!, $after: String) {
    repository(owner: $owner, name: $name) {
      pullRequest(number: $number) {
        reviewThreads(first: 50, after: $after) {
          pageInfo { hasNextPage endCursor }
          nodes {
            id
            isResolved
            path
            line
            comments(first: 100) {
              nodes {
                fullDatabaseId
                body
                createdAt
                author { __typename login }
              }
            }
          }
        }
      }
    }
  }
`;

const commentSchema = z.object({
  author: z.object({ __typename: z.string(), login: z.string() }).nullable(),
  body: z.string(),
  createdAt: z.string(),
  fullDatabaseId: z.coerce.number().int().positive(),
});
const threadSchema = z.object({
  comments: z.object({ nodes: z.array(commentSchema) }),
  id: z.string(),
  isResolved: z.boolean(),
  line: z.number().nullable(),
  path: z.string(),
});
const pageSchema = z.object({
  repository: z.object({
    pullRequest: z.object({
      reviewThreads: z.object({
        nodes: z.array(threadSchema),
        pageInfo: z.object({
          endCursor: z.string().nullable(),
          hasNextPage: z.boolean(),
        }),
      }),
    }),
  }),
});

function toComment({
  author,
  body,
  createdAt,
  fullDatabaseId,
}: z.infer<typeof commentSchema>): ReviewThreadComment {
  const isBot = author?.__typename === "Bot";
  const login = author?.login ?? deletedAccount;
  return {
    // GraphQL leaves out the `[bot]` that REST and `reviewBotLogins` have.
    authorLogin: isBot && !login.endsWith("[bot]") ? `${login}[bot]` : login,
    authorType: isBot ? "bot" : "person",
    body,
    createdAt,
    id: fullDatabaseId,
  };
}

export async function readReviewThreads({
  github,
  number,
  repository,
}: PullRequestRef): Promise<GitHubAnswer<ReviewThread[]>> {
  const [owner, name] = repository.split("/");
  const threads: ReviewThread[] = [];
  let after: string | undefined;
  do {
    const answer = await github.graphql(pageSchema, threadsQuery, {
      ...(after === undefined ? {} : { after }),
      name,
      number,
      owner,
    });
    if (answer.type === "failed") return answer;
    const { nodes, pageInfo } =
      answer.data.repository.pullRequest.reviewThreads;
    for (const { comments, id, isResolved, line, path } of nodes)
      threads.push({
        comments: comments.nodes.map(toComment),
        id,
        isResolved,
        path,
        ...(line === null ? {} : { line }),
      });
    after = pageInfo.hasNextPage
      ? (pageInfo.endCursor ?? undefined)
      : undefined;
  } while (after !== undefined);
  return { data: threads, type: "ok" };
}
