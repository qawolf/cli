import { z } from "zod";

import { reviewBotLogins } from "~/core/review/names.js";
import type { PullRequestRef } from "~/domains/review/pullRequest/types.js";

import { required } from "./required.js";

const eventSchema = z.object({
  actor: z.object({ login: z.string() }).nullish(),
  event: z.string(),
  requested_reviewer: z.object({ login: z.string() }).nullish(),
  requested_team: z.object({ slug: z.string() }).nullish(),
});

export type RequestedReviewer = { handle: string; isByUs: boolean };

export async function readRequested({
  github,
  number,
  repository,
}: PullRequestRef): Promise<RequestedReviewer[]> {
  const events = required(
    await github.list(eventSchema, {
      path: `/repos/${repository}/issues/${String(number)}/events`,
    }),
    "list who was asked to review",
  );
  const [organization] = repository.split("/");
  return events.flatMap(
    ({ actor, event, requested_reviewer: person, requested_team: team }) => {
      const handle = team ? `${organization}/${team.slug}` : person?.login;
      return event === "review_requested" && handle !== undefined
        ? [{ handle, isByUs: reviewBotLogins.includes(actor?.login ?? "") }]
        : [];
    },
  );
}
