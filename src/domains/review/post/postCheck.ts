import { z } from "zod";

import { checkIdentityOf, isCheckOf } from "~/core/review/checkIdentity.js";
import { reviewCheckName } from "~/core/review/names.js";
import type { GitHubClient } from "~/shell/github/types.js";

import { required } from "./required.js";
import type { Clients } from "./types.js";

const checkSchema = z.object({
  app: z.object({ slug: z.string() }).nullish(),
  conclusion: z.string().nullish(),
  details_url: z.string().nullish(),
  external_id: z.string().nullish(),
  id: z.number(),
});
const checksSchema = z.object({ check_runs: z.array(checkSchema) });

export type PostedCheck = z.infer<typeof checkSchema>;
export type CheckConclusion = "failure" | "neutral" | "skipped" | "success";

/** The newest check on a commit that one of these posted for this pull request and base. */
export async function findCheck({
  client,
  commit,
  mergeBase,
  postedBy,
  pullRequest,
  repositoryPath,
}: {
  client: GitHubClient;
  commit: string;
  mergeBase: string;
  postedBy: readonly Clients["postsAs"][];
  pullRequest: number;
  repositoryPath: string;
}): Promise<PostedCheck | undefined> {
  const { check_runs: checks } = required(
    await client.request(checksSchema, {
      path: `${repositoryPath}/commits/${commit}/check-runs`,
      query: { check_name: reviewCheckName, filter: "all", per_page: 100 },
    }),
    "list the checks",
  );
  const ours = checks
    .filter(({ app }) => postedBy.some((poster) => poster === app?.slug))
    .toSorted((a, b) => b.id - a.id);
  const own = ours.find(({ external_id: identity }) =>
    isCheckOf({ mergeBase, pullRequest }, identity ?? ""),
  );
  const hasNamedCheck = ours.some(({ external_id: identity }) => identity);
  return own ?? (hasNamedCheck ? undefined : ours[0]);
}

/** A new check each time, because GitHub sends no event when a finished one changes. */
export async function postCheck({
  clients,
  commit,
  conclusion,
  mergeBase,
  pullRequest,
  repositoryPath,
  text,
  url,
  what = "Read the review",
}: {
  clients: Clients;
  commit: string;
  conclusion: CheckConclusion | "pending";
  mergeBase?: string | undefined;
  pullRequest: number;
  repositoryPath: string;
  text: string;
  url: string;
  what?: string;
}): Promise<void> {
  required(
    await clients.posting.request(z.unknown(), {
      body: {
        ...(conclusion === "pending"
          ? { status: "in_progress" }
          : {
              completed_at: new Date().toISOString(),
              conclusion,
              status: "completed",
            }),
        details_url: url,
        external_id: checkIdentityOf({ mergeBase, pullRequest }),
        head_sha: commit,
        name: reviewCheckName,
        output: { summary: `${text}. [${what}](${url})`, title: text },
      },
      method: "POST",
      path: `${repositoryPath}/check-runs`,
    }),
    "post the check",
  );
}
