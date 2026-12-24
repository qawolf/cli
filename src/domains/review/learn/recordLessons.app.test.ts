import { expect, it } from "bun:test";

import { lessonIdOf } from "~/core/review/learn/lessons.js";
import type { GitHubClient } from "~/shell/github/types.js";

import { makeLearnRepository } from "./learnRepository.testUtils.js";
import { recordLessons } from "./recordLessons.js";

const check = "Check rate limits.";
const rule = {
  check,
  evidence: "The job failed.",
  id: lessonIdOf(check),
  source: "missed-by-review" as const,
};

function withoutCodeAccess(client: GitHubClient): GitHubClient {
  return {
    ...client,
    graphql: (schema, query, variables) =>
      /defaultBranchRef|object\(/.test(query)
        ? Promise.resolve({
            message: "Resource not accessible by integration",
            status: 200,
            type: "failed",
          })
        : client.graphql(schema, query, variables),
  };
}

it("suggests a rule when the app that posts can't read code", async () => {
  const { client, repository } = makeLearnRepository({
    taught: [[rule], [rule], [rule]],
  });
  const outcome = await recordLessons({
    pullRequest: 9,
    repository: "acme/shop",
    result: { lessons: [], version: 1 },
    reviewGitHub: withoutCodeAccess(client),
    workflowGitHub: client,
  });
  expect(outcome).toMatchObject({ rules: [{ type: "opened" }], type: "done" });
  expect(repository.pullRequests).toHaveLength(1);
});
