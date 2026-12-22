import { z } from "zod";

import { laneLabels } from "~/core/review/names.js";
import type { Lane } from "~/core/review/result.js";
import type { GitHubAnswer } from "~/shell/github/types.js";

import { PostingError, required } from "./required.js";
import type { PostContext } from "./types.js";

const looks = {
  fast: { color: "2da44e", description: "No person has to review it" },
  slow: { color: "bf8700", description: "A person has to approve it" },
} as const;
const labelSchema = z.object({ name: z.string() });

const isStatus = (answer: GitHubAnswer<unknown>, status: number) =>
  answer.type === "failed" && answer.status === status;

async function ensureLabel(
  { clients, repositoryPath }: PostContext,
  lane: Lane,
): Promise<void> {
  const name = laneLabels[lane];
  const found = await clients.posting.request(labelSchema, {
    path: `${repositoryPath}/labels/${encodeURIComponent(name)}`,
  });
  if (!isStatus(found, 404)) {
    required(found, "show the lane labels");
    return;
  }
  const made = await clients.posting.request(labelSchema, {
    body: { name, ...looks[lane] },
    method: "POST",
    path: `${repositoryPath}/labels`,
  });
  // Another pull request's run can make it first, which answers 422.
  if (!isStatus(made, 422)) required(made, "create the lane labels");
}

async function changeLabels(context: PostContext, lane: Lane): Promise<void> {
  const { clients, links, repositoryPath } = context;
  await ensureLabel(context, "fast");
  await ensureLabel(context, "slow");
  const path = `${repositoryPath}/issues/${links.pullRequest}/labels`;
  const labels = required(
    await clients.posting.list(labelSchema, { path }),
    "list the pull request's labels",
  );
  const has = (name: string) => labels.some((label) => label.name === name);
  if (!has(laneLabels[lane]))
    required(
      await clients.posting.request(z.unknown(), {
        body: { labels: [laneLabels[lane]] },
        method: "POST",
        path,
      }),
      "add the lane label",
    );
  const other = laneLabels[lane === "fast" ? "slow" : "fast"];
  if (!has(other)) return;
  const removed = await clients.posting.request(z.unknown(), {
    method: "DELETE",
    path: `${path}/${encodeURIComponent(other)}`,
  });
  if (!isStatus(removed, 404)) required(removed, "remove the old lane label");
}

/** A label that fails is reported, and never stops the check or the summary. */
export async function setLaneLabel(
  context: PostContext,
  lane: Lane,
): Promise<void> {
  try {
    await changeLabels(context, lane);
  } catch (error) {
    if (!(error instanceof PostingError)) throw error;
    context.reportProblem(error.message);
  }
}
