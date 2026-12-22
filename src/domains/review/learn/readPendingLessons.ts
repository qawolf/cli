import { z } from "zod";

import type { HeldLessons } from "~/core/review/learn/lessons.js";
import { lessonLabel } from "~/core/review/names.js";
import { readStateBlock, type ReviewState } from "~/core/review/state.js";
import {
  findSummary,
  readSummary,
} from "~/domains/review/pullRequest/readSummary.js";
import type { GitHubAnswer, GitHubClient } from "~/shell/github/types.js";

/** The newest 1,000 pull requests that taught something. */
const maxPages = 20;

const query = `query ($owner: String!, $name: String!, $label: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(
      labels: [$label], states: [CLOSED, MERGED], first: 50, after: $after,
      orderBy: { field: CREATED_AT, direction: DESC }
    ) {
      nodes {
        number
        comments(first: 50) {
          nodes { author { __typename login } body }
          pageInfo { hasNextPage }
        }
      }
      pageInfo { endCursor hasNextPage }
    }
  }
}`;

const pullRequestSchema = z.object({
  comments: z.object({
    nodes: z.array(
      z.object({
        author: z
          .object({ __typename: z.string(), login: z.string() })
          .nullish(),
        body: z.string(),
      }),
    ),
    pageInfo: z.object({ hasNextPage: z.boolean() }),
  }),
  number: z.number(),
});
const pageSchema = z.object({
  repository: z.object({
    pullRequests: z.object({
      nodes: z.array(pullRequestSchema),
      pageInfo: z.object({
        endCursor: z.string().nullish(),
        hasNextPage: z.boolean(),
      }),
    }),
  }),
});

async function readState({
  github,
  pullRequest: { comments, number },
  repository,
}: {
  github: GitHubClient;
  pullRequest: z.infer<typeof pullRequestSchema>;
  repository: string;
}): Promise<GitHubAnswer<ReviewState | undefined>> {
  if (comments.pageInfo.hasNextPage) {
    const answer = await readSummary({ github, number, repository });
    return answer.type === "failed"
      ? answer
      : { data: answer.data?.state, type: "ok" };
  }
  const summary = findSummary(
    comments.nodes.map(({ author, body }) => ({
      body,
      // GraphQL leaves out "[bot]", so a person could have the same login.
      user: author && {
        login: `${author.login}[bot]`,
        type: author.__typename,
      },
    })),
  );
  return { data: summary && readStateBlock(summary.body), type: "ok" };
}

/** Every lesson pull requests hold, also the ones the team already decided on. */
export async function readPendingLessons({
  github,
  repository,
}: {
  github: GitHubClient;
  repository: string;
}): Promise<GitHubAnswer<HeldLessons[]>> {
  const [owner, name] = repository.split("/");
  const held: HeldLessons[] = [];
  let after: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const answer = await github.graphql(pageSchema, query, {
      after,
      label: lessonLabel,
      name,
      owner,
    });
    if (answer.type === "failed") return answer;
    const { nodes, pageInfo } = answer.data.repository.pullRequests;
    for (const pullRequest of nodes) {
      const state = await readState({ github, pullRequest, repository });
      if (state.type === "failed") return state;
      if (state.data)
        held.push({
          lessons: state.data.lessons,
          pullRequest: pullRequest.number,
        });
    }
    after = pageInfo.endCursor ?? undefined;
    if (!pageInfo.hasNextPage || after === undefined) break;
  }
  return { data: held, type: "ok" };
}
