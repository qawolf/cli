import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import type { FindingState } from "~/core/review/state.js";
import type { ReviewThread } from "~/domains/review/pullRequest/types.js";

import { withEitherClient } from "./required.js";
import type { PostContext } from "./types.js";

const reopen = `mutation ($threadId: ID!) {
  unresolveReviewThread(input: { threadId: $threadId }) { thread { id } }
}`;

export async function reopenThread(
  { clients, log }: PostContext,
  { finding, thread }: { finding: FindingState; thread: ReviewThread },
): Promise<void> {
  const isOurs = finding.startedBy === undefined;
  const isHolding = finding.level === "blocking" && finding.status === "open";
  if (!thread.isResolved || !isOurs || !isHolding) return;
  const answer = await withEitherClient(clients, (client) =>
    client.graphql(z.unknown(), reopen, { threadId: thread.id }),
  );
  if (answer.type === "failed")
    log(reviewPostMessages.threadNotReopened(answer));
}
