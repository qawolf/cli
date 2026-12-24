import { createHash } from "node:crypto";

import { reviewBotLogins } from "~/core/review/names.js";
import { readFindingMarker } from "~/core/review/render/markers.js";

import { isTeamReply } from "./isTeamReply.js";
import type { ReviewThread, ReviewThreadComment } from "./types.js";

export const isOurFinding = ({
  authorLogin,
  body,
}: Pick<ReviewThreadComment, "authorLogin" | "body">): boolean =>
  reviewBotLogins.includes(authorLogin) &&
  readFindingMarker(body) !== undefined;

export function repliesToOurFinding({
  comments,
}: ReviewThread): ReviewThreadComment[] {
  const index = comments.findLastIndex(isOurFinding);
  return index === -1 ? [] : comments.slice(index + 1);
}

export function repliesSinceOurFinding({
  comments,
}: ReviewThread): ReviewThreadComment[] {
  const ours = Math.max(comments.findLastIndex(isOurFinding), 0);
  return comments.slice(ours + 1);
}

export function threadsByOthers(
  threads: readonly ReviewThread[],
  canPush: ReadonlySet<string>,
): ReviewThread[] {
  const isOnTheTeam = isTeamReply(canPush);
  return threads.filter(
    ({ comments: [first] }) =>
      first !== undefined &&
      !isOurFinding(first) &&
      (first.authorType === "bot" || isOnTheTeam(first)),
  );
}

export function repliesFromTeam(
  { comments }: ReviewThread,
  canPush: ReadonlySet<string>,
): ReviewThreadComment[] {
  const isOnTheTeam = isTeamReply(canPush);
  return comments
    .slice(1)
    .filter((reply) => reply.authorType === "bot" || isOnTheTeam(reply));
}

export function checkedMarkOf(
  thread: ReviewThread,
  canPush: ReadonlySet<string>,
): string {
  const [first] = thread.comments;
  const said = [first, ...repliesFromTeam(thread, canPush)];
  const hash = createHash("sha256")
    .update(said.map((comment) => comment?.body).join("\n"))
    .digest("hex")
    .slice(0, 8);
  return `${first?.id ?? ""}:${hash}`;
}
