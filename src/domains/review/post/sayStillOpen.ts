import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { reviewBotLogins } from "~/core/review/names.js";
import { shortCommit } from "~/core/review/render/links.js";
import { renderStillOpen, stillOpenIn } from "~/core/review/render/replies.js";
import type { ReviewResult } from "~/core/review/result.js";
import type { FindingState } from "~/core/review/state.js";
import { findReplyToAnswer } from "~/domains/review/pullRequest/findReplyToAnswer.js";

import { threadOf } from "./planFindings.js";
import { withEitherClient } from "./required.js";
import { replyInThread } from "./settleFindings.js";
import type { PostContext, ReviewInputs } from "./types.js";

const reopen = `mutation ($threadId: ID!) {
  unresolveReviewThread(input: { threadId: $threadId }) { thread { id } }
}`;

export async function sayStillOpen(
  context: PostContext,
  { canPush, threads }: ReviewInputs,
  {
    findings,
    stillOpen = [],
  }: {
    findings: readonly FindingState[];
    stillOpen: ReviewResult["stillOpen"];
  },
): Promise<void> {
  const { clients, links, log } = context;
  const commit = shortCommit(links.headSha);
  for (const finding of findings) {
    const { commentId, id, level, startedBy, status } = finding;
    const said = stillOpen.find((one) => one.id === id);
    const thread = threadOf(finding, threads);
    if (said === undefined || commentId === undefined || thread === undefined)
      continue;
    if (level !== "blocking" || status !== "open") continue;
    const reply = findReplyToAnswer(thread, { canPush, finding });
    const isSaid =
      reply === undefined &&
      thread.comments.some(
        ({ authorLogin, body }) =>
          reviewBotLogins.includes(authorLogin) &&
          body.includes(stillOpenIn(commit)),
      );
    if (!isSaid)
      await replyInThread(
        context,
        commentId,
        renderStillOpen({ commit, note: said.note, replyTo: reply?.id }),
      );
    if (!thread.isResolved || startedBy !== undefined) continue;
    const answer = await withEitherClient(clients, (client) =>
      client.graphql(z.unknown(), reopen, { threadId: thread.id }),
    );
    if (answer.type === "failed")
      log(reviewPostMessages.threadNotReopened(answer));
  }
}
