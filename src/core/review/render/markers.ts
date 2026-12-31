/** Hidden text at the start of what this review posts, so a later run finds its own words. */
export const summaryMarker = "<!-- qawolf-code-review -->";
export const answersReviewRequestsMarker =
  "<!-- qawolf-code-review-answers-requests -->";
export const settledMarker = "<!-- qawolf-code-review-settled -->";
export const waitsForThreadsMarker =
  "<!-- qawolf-code-review-waits-for-threads -->";
export const threadResolvedMarkerStart =
  "<!-- qawolf-code-review-waits-for-threads resolved:";
export const approvalMarker = "<!-- qawolf-code-review-approval -->";

export function findingMarkerOf(id: string): string {
  return `<!-- qawolf-code-review-finding ${id} -->`;
}

/** What the review did about one reply. `dispute` leaves it to a person. */
export type AnswerKind =
  | "cant-fix"
  | "defer"
  | "dispute"
  | "fix"
  | "hold"
  | "settle"
  | "still-open";

export function answerMarkerOf(replyId: number, kind: AnswerKind): string {
  return `<!-- qawolf-code-review-answer ${replyId} ${kind} -->`;
}

/** At the start too, or right after `settledMarker`. */
export function readAnswerMarker(
  body: string,
): { kind: AnswerKind; replyId: number } | undefined {
  const text = body.startsWith(settledMarker)
    ? body.slice(settledMarker.length).trimStart()
    : body;
  const [, replyId, kind] =
    /^<!-- qawolf-code-review-answer (\d+) (cant-fix|defer|dispute|fix|hold|settle|still-open) -->/.exec(
      text,
    ) ?? [];
  return kind === undefined
    ? undefined
    : { kind: kind as AnswerKind, replyId: Number(replyId) };
}

/** Only at the very start: anywhere else, someone could have typed it. */
export function readFindingMarker(body: string): string | undefined {
  return /^<!-- qawolf-code-review-finding ([0-9a-f]{12}) -->/.exec(body)?.[1];
}
