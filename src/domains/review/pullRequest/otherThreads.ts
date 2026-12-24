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
  const index = comments.findIndex(isOurFinding);
  return index === -1 ? [] : comments.slice(index + 1);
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
