import { z } from "zod";

import type { Lesson } from "~/core/review/learn/lessons.js";
import { lessonBranchOf } from "~/core/review/learn/lessonPullRequest.js";
import type { GitHubAnswer, GitHubClient } from "~/shell/github/types.js";

const pullRequestsSchema = z.object({
  nodes: z.array(
    z.object({ isCrossRepository: z.boolean(), state: z.string() }),
  ),
});
const answerSchema = z.object({
  repository: z
    .object({
      defaultBranchRef: z.object({
        name: z.string(),
        target: z.object({ oid: z.string() }),
      }),
    })
    .catchall(pullRequestsSchema),
});

export type DefaultBranch = { commit: string; name: string };

/**
 * Which lessons already have a pull request, in any state. One from a fork
 * doesn't count: a stranger could open and close it to block a lesson.
 */
export async function readSettledLessons({
  github,
  lessons,
  repository,
}: {
  github: GitHubClient;
  lessons: readonly Lesson[];
  repository: string;
}): Promise<
  GitHubAnswer<{
    defaultBranch: DefaultBranch;
    openCount: number;
    settled: ReadonlySet<string>;
  }>
> {
  const [owner, name] = repository.split("/");
  const names = lessons.map((_, index) => `lesson${String(index)}`);
  const query = `query ($owner: String!, $name: String!, ${names.map((key) => `$${key}: String!`).join(", ")}) {
  repository(owner: $owner, name: $name) {
    defaultBranchRef { name target { oid } }
    ${names.map((key) => `${key}: pullRequests(headRefName: $${key}, first: 100) { nodes { isCrossRepository state } }`).join("\n    ")}
  }
}`;
  const branches = new Map<string, unknown>(
    lessons.map((lesson, index) => [
      `lesson${String(index)}`,
      lessonBranchOf(lesson),
    ]),
  );
  const answer = await github.graphql(answerSchema, query, {
    ...Object.fromEntries<unknown>(branches),
    name,
    owner,
  });
  if (answer.type === "failed") return answer;
  const { defaultBranchRef, ...found } = answer.data.repository;
  const settled = new Set<string>();
  let openCount = 0;
  lessons.forEach(({ id }, index) => {
    const own = (found[names[index] ?? ""]?.nodes ?? []).filter(
      ({ isCrossRepository }) => !isCrossRepository,
    );
    if (own.length > 0) settled.add(id);
    if (own.some(({ state }) => state === "OPEN")) openCount += 1;
  });
  return {
    data: {
      defaultBranch: {
        commit: defaultBranchRef.target.oid,
        name: defaultBranchRef.name,
      },
      openCount,
      settled,
    },
    type: "ok",
  };
}
