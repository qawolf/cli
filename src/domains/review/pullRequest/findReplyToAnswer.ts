import { reviewBotLogins } from "~/core/review/names.js";
import { readAnswerMarker } from "~/core/review/render/markers.js";
import type { FindingState } from "~/core/review/state.js";

import { isTeamReply } from "./isTeamReply.js";
import { repliesToOurFinding } from "./otherThreads.js";
import type { ReviewThread, ReviewThreadComment } from "./types.js";

export function findReplyToAnswer(
  thread: ReviewThread,
  {
    canPush,
    finding: { startedBy },
  }: { canPush: ReadonlySet<string>; finding: Pick<FindingState, "startedBy"> },
): ReviewThreadComment | undefined {
  const comments =
    startedBy === undefined ? thread.comments : repliesToOurFinding(thread);
  const reply = comments.findLast(isTeamReply(canPush));
  const isAnswered = comments.some(
    ({ authorLogin, body }) =>
      reviewBotLogins.includes(authorLogin) &&
      readAnswerMarker(body)?.replyId === reply?.id,
  );
  return isAnswered ? undefined : reply;
}
