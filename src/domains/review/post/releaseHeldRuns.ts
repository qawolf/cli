import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";

import type { PostContext, ReviewInputs } from "./types.js";

const heldSchema = z.object({
  workflow_runs: z.array(
    z.object({
      actor: z.object({ login: z.string() }).nullish(),
      id: z.number(),
    }),
  ),
});

export async function releaseHeldRuns(
  { clients, links, log, reportProblem, repositoryPath }: PostContext,
  { summary }: ReviewInputs,
): Promise<void> {
  const isOurFix = summary?.state?.lastFix?.commit === links.headSha;
  if (!isOurFix || clients.workflow === undefined) return;
  const { workflow } = clients;
  const runs = `${repositoryPath}/actions/runs`;
  const found = await workflow.request(heldSchema, {
    path: runs,
    query: {
      head_sha: links.headSha,
      per_page: 100,
      status: "action_required",
    },
  });
  if (found.type === "failed") {
    reportProblem(reviewPostMessages.runsNotReleased(found.message));
    return;
  }
  const held = found.data.workflow_runs.filter(
    ({ actor }) => actor?.login === "github-actions[bot]",
  );
  for (const { id } of held) {
    const released = await workflow.request(z.unknown(), {
      method: "POST",
      path: `${runs}/${id}/approve`,
    });
    if (released.type === "failed")
      reportProblem(reviewPostMessages.runsNotReleased(released.message));
    else log(reviewPostMessages.runReleased(id));
  }
}
