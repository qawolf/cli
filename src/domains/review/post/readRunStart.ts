import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";

import type { PostContext } from "./types.js";

const jobsSchema = z.object({
  jobs: z.array(z.object({ started_at: z.string().nullish() })),
});

export async function readRunStart(
  {
    clients: { workflow },
    log,
    repositoryPath,
  }: Pick<PostContext, "clients" | "log" | "repositoryPath">,
  runId: string,
): Promise<string | undefined> {
  if (workflow === undefined) return undefined;
  const answer = await workflow.request(jobsSchema, {
    path: `${repositoryPath}/actions/runs/${runId}/jobs`,
    query: { filter: "latest", per_page: 100 },
  });
  if (answer.type === "failed") {
    log(reviewPostMessages.runStartUnknown(answer.message));
    return undefined;
  }
  const [earliest] = answer.data.jobs
    .flatMap(({ started_at: startedAt }) => startedAt ?? [])
    .toSorted();
  return earliest;
}
