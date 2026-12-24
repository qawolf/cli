import type { FindingState } from "~/core/review/state.js";
import { isOurFinding } from "~/domains/review/pullRequest/otherThreads.js";
import type {
  ReviewThread,
  ReviewThreadComment,
} from "~/domains/review/pullRequest/types.js";

export const clean = (body: string) => body.replace(/<!--.*?-->\s*/g, "");

export function wordsOf({ comments }: ReviewThread): ReviewThreadComment[] {
  const ours = comments.findLast(isOurFinding);
  return comments.filter((comment, index) => index === 0 || comment === ours);
}

export const textOf = (
  { title, why }: FindingState,
  posted: readonly ReviewThreadComment[],
): string =>
  posted.length === 0
    ? (why ?? title)
    : posted.map(({ body }) => clean(body)).join("\n\n");
