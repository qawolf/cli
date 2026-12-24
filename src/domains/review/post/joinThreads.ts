import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { renderAgreement } from "~/core/review/render/agreement.js";
import { renderFinding } from "~/core/review/render/finding.js";
import type { ReviewThread } from "~/domains/review/pullRequest/types.js";

import type { FindingFixes } from "./chooseFixes.js";
import type { NewFinding } from "./chooseThreads.js";
import { abilitiesFor } from "./findingAbilities.js";
import { withEitherClient } from "./required.js";
import { replyInThread } from "./settleFindings.js";
import type { PostContext } from "./types.js";

async function react(
  { clients, log, repositoryPath }: PostContext,
  commentId: number,
): Promise<void> {
  const answer = await withEitherClient(clients, (client) =>
    client.request(z.unknown(), {
      body: { content: "+1" },
      method: "POST",
      path: `${repositoryPath}/pulls/comments/${commentId}/reactions`,
    }),
  );
  if (answer.type === "failed")
    log(reviewPostMessages.reactionRefused(answer.message));
}

const hasAnswerFromPerson = ({ comments: [, ...replies] }: ReviewThread) =>
  replies.some(({ authorType }) => authorType === "person");

export async function joinThreads(
  context: PostContext,
  findings: readonly NewFinding[],
  fixes: FindingFixes,
): Promise<Map<string, number>> {
  const agreements = new Map<string, number>();
  for (const one of findings) {
    const { finding, id, joins } = one;
    const commentId = joins?.thread.comments[0]?.id;
    if (joins === undefined || commentId === undefined) continue;
    if (finding.level === "suggestion") {
      await react(context, commentId);
      continue;
    }
    const abilities = {
      ...abilitiesFor(one, context, fixes),
      suggestsEdits: false,
    };
    const saysWhy = !joins.isNamedByAgent || hasAnswerFromPerson(joins.thread);
    const agreement = await replyInThread(
      context,
      commentId,
      saysWhy
        ? renderFinding({ abilities, finding, id, links: context.links })
        : renderAgreement({ abilities, finding, id }),
    );
    agreements.set(id, agreement);
  }
  return agreements;
}
