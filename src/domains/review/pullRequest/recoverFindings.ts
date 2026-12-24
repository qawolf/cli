import { reviewBotLogins } from "~/core/review/names.js";
import {
  readAnswerMarker,
  readFindingMarker,
  settledMarker,
} from "~/core/review/render/markers.js";
import type { FindingState } from "~/core/review/state.js";

import { isOurFinding, repliesToOurFinding } from "./otherThreads.js";
import type { ReviewThread } from "./types.js";

const headline = /^\*\*(Blocking|Suggestion): (.*)\*\*$/m;

function readFinding(thread: ReviewThread): FindingState | undefined {
  const [first] = thread.comments;
  const posted = thread.comments.findLast(isOurFinding);
  if (first === undefined || posted === undefined) return undefined;
  const id = readFindingMarker(posted.body);
  const ours = repliesToOurFinding(thread).filter(({ authorLogin }) =>
    reviewBotLogins.includes(authorLogin),
  );
  const answers = ours.map(({ body }) => readAnswerMarker(body));
  const wasDeferred = answers.some((answer) => answer?.kind === "defer");
  const isSettled =
    (thread.isResolved && !wasDeferred) ||
    ours.some(({ body }) => body.startsWith(settledMarker));
  if (id === undefined || isSettled) return undefined;
  const last = answers.findLast(
    (answer) => answer !== undefined && answer.kind !== "cant-fix",
  );
  const isDeferred = last?.kind === "defer";
  const [, level, title] = headline.exec(posted.body) ?? [];
  return {
    ...(posted === first ? {} : { agreedIn: posted.id }),
    commentId: first.id,
    file: thread.path,
    id,
    ...(isDeferred ? { leftToPersonIn: last.replyId } : {}),
    // One that can't be read holds the merge, rather than letting it through.
    level: level === "Suggestion" ? "suggestion" : "blocking",
    line: thread.line ?? 1,
    ...(posted === first ? {} : { startedBy: first.authorLogin }),
    status: isDeferred ? "deferred" : "open",
    title: (title ?? "A finding")
      .replace(/\\([^\w\s])|\\_/g, (_, character?: string) => character ?? "_")
      .replace(/\u200b/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&amp;/g, "&"),
  };
}

/**
 * The summary's hidden block can be lost: a run stopped after it commented, or
 * someone deleted the summary. The open threads still say what is open.
 */
export function recoverFindings(
  known: readonly FindingState[],
  threads: readonly ReviewThread[],
): FindingState[] {
  const byId = new Map(known.map((finding) => [finding.id, finding]));
  for (const thread of threads) {
    const found = readFinding(thread);
    if (found === undefined) continue;
    const before = byId.get(found.id);
    const wasSettled =
      before?.status === "fixed" || before?.status === "answered";
    const cameBack =
      before?.commentId === found.commentId
        ? before?.agreedIn !== found.agreedIn
        : wasSettled;
    if (before === undefined || cameBack) byId.set(found.id, found);
  }
  return [...byId.values()];
}
