import { z } from "zod";

import { reviewCheckName } from "~/core/review/names.js";
import type { GitHubClient } from "~/shell/github/types.js";

import { required } from "./required.js";
import type { Clients } from "./types.js";

const checkSchema = z.object({
  app: z.object({ slug: z.string() }).nullish(),
  conclusion: z.string().nullish(),
  details_url: z.string().nullish(),
  id: z.number(),
});
const checksSchema = z.object({ check_runs: z.array(checkSchema) });

export type PostedCheck = z.infer<typeof checkSchema>;

/** The newest check on a commit that one of these posted. */
export async function findCheck({
  client,
  commit,
  postedBy,
  repositoryPath,
}: {
  client: GitHubClient;
  commit: string;
  postedBy: readonly Clients["postsAs"][];
  repositoryPath: string;
}): Promise<PostedCheck | undefined> {
  const { check_runs: checks } = required(
    await client.request(checksSchema, {
      path: `${repositoryPath}/commits/${commit}/check-runs`,
      query: { check_name: reviewCheckName, per_page: 100 },
    }),
    "list the checks",
  );
  return checks
    .filter(({ app }) => postedBy.some((poster) => poster === app?.slug))
    .toSorted((a, b) => b.id - a.id)[0];
}

/** One check for each commit. A second run changes the first one's. */
export async function postCheck({
  clients,
  commit,
  passed,
  repositoryPath,
  startedAt,
  text,
  url,
}: {
  clients: Clients;
  commit: string;
  passed: boolean;
  repositoryPath: string;
  startedAt?: string | undefined;
  text: string;
  url: string;
}): Promise<void> {
  const existing = await findCheck({
    client: clients.posting,
    commit,
    postedBy: [clients.postsAs],
    repositoryPath,
  });
  const body = {
    completed_at: new Date().toISOString(),
    conclusion: passed ? "success" : "failure",
    details_url: url,
    output: { summary: `${text}. [Read the review](${url})`, title: text },
    status: "completed",
    ...(startedAt === undefined ? {} : { started_at: startedAt }),
  };
  const path = `${repositoryPath}/check-runs`;
  required(
    await clients.posting.request(
      z.unknown(),
      existing
        ? { body, method: "PATCH", path: `${path}/${existing.id}` }
        : {
            body: { ...body, head_sha: commit, name: reviewCheckName },
            method: "POST",
            path,
          },
    ),
    "post the check",
  );
}
