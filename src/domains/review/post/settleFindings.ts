import { z } from "zod";

import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { reviewBotLogins } from "~/core/review/names.js";
import { renderSettledReply } from "~/core/review/render/replies.js";
import { shortCommit } from "~/core/review/render/links.js";
import {
  readAnswerMarker,
  settledMarker,
} from "~/core/review/render/markers.js";

import type { SettledFinding } from "./planFindings.js";
import { required, withEitherClient } from "./required.js";
import type { PostContext } from "./types.js";

const resolve = `mutation ($threadId: ID!) {
  resolveReviewThread(input: { threadId: $threadId }) { thread { id } }
}`;

/** Posts below a finding's comment. */
export async function replyInThread(
  { clients, links, repositoryPath }: PostContext,
  commentId: number,
  body: string,
): Promise<void> {
  required(
    await clients.posting.request(z.unknown(), {
      body: { body },
      method: "POST",
      path: `${repositoryPath}/pulls/${links.pullRequest}/comments/${commentId}/replies`,
    }),
    "post a reply",
  );
}

/** Says once why each finding is settled, then resolves its thread. */
export async function settleFindings(
  context: PostContext,
  settled: readonly SettledFinding[],
): Promise<void> {
  const { clients, links, log } = context;
  for (const { finding, how, note, replyTo, thread } of settled) {
    if (thread === undefined || finding.commentId === undefined) continue;
    const isOurThread = finding.startedBy === undefined;
    const nobodyAsked =
      finding.level === "suggestion" || how === "fixed" || how === "left";
    if (!isOurThread && nobodyAsked) continue;
    const saysSo = (body: string) => {
      if (how !== "deferred") return body.startsWith(settledMarker);
      const answer = readAnswerMarker(body);
      return answer?.kind === "defer" && answer.replyId === replyTo;
    };
    const hasReply = thread.comments.some(
      ({ authorLogin, body }) =>
        reviewBotLogins.includes(authorLogin) && saysSo(body),
    );
    if (!hasReply) {
      const commit = shortCommit(links.headSha);
      await replyInThread(
        context,
        finding.commentId,
        renderSettledReply({ commit, how, isOurThread, note, replyTo }),
      );
    }
    if (thread.isResolved || !isOurThread) continue;
    const answer = await withEitherClient(clients, (client) =>
      client.graphql(z.unknown(), resolve, { threadId: thread.id }),
    );
    if (answer.type === "failed")
      log(reviewPostMessages.threadNotResolved(answer));
  }
}
