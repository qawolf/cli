import type { ReviewThreadComment } from "./types.js";

export const isTeamReply =
  (canPush: ReadonlySet<string>) =>
  ({
    authorLogin,
    authorType,
  }: Pick<ReviewThreadComment, "authorLogin" | "authorType">): boolean =>
    authorType === "person" && canPush.has(authorLogin);
