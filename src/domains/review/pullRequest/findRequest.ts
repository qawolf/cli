import { reviewBotLogins } from "~/core/review/names.js";
import {
  type AnswerKind,
  readAnswerMarker,
  readFindingMarker,
} from "~/core/review/render/markers.js";
import { isUnsettled } from "~/core/review/secondLook.js";
import type {
  FindingState,
  ReviewState,
  Verdict,
} from "~/core/review/state.js";
import { isFixAllTicked, type ReviewTask } from "~/core/review/task.js";

import type { Summary } from "./readSummary.js";
import type {
  PullRequest,
  ReviewThread,
  ReviewThreadComment,
} from "./types.js";

type Nothing = { reason: string; type: "nothing" };
const nothing = (reason: string): Nothing => ({ reason, type: "nothing" });

/**
 * The state of a review of exactly this commit. Without one, nothing may be
 * answered: the answer passes the check, and nobody read this commit yet.
 */
export function reviewOf(
  summary: Summary | undefined,
  {
    baseRef,
    headSha,
    mergeBase,
  }: Pick<PullRequest, "baseRef" | "headSha"> & {
    mergeBase: string | undefined;
  },
): (ReviewState & { verdict: Verdict }) | undefined {
  const state = summary?.state;
  if (state?.verdict === undefined || state.reviewedCommit !== headSha)
    return undefined;
  const {
    reviewedBaseBranch = baseRef,
    reviewedMergeBase = mergeBase,
    verdict,
  } = state;
  return reviewedBaseBranch === baseRef && reviewedMergeBase === mergeBase
    ? { ...state, verdict }
    : undefined;
}

export const notReviewedYet = nothing(
  "The newest commit has no review yet. Its review reads the replies too.",
);

export type FoundReply = {
  /** What an earlier run already did about this reply. */
  answered: AnswerKind | undefined;
  finding: FindingState;
  /** It already disagreed in this thread, before this reply. */
  hasHeld: boolean;
  thread: ReviewThread;
  type: "found";
};

/** The open finding that a reply is about, when it is a reply this review answers. */
export function findReply({
  canPush,
  commentId,
  findings,
  threads,
}: {
  canPush: ReadonlySet<string>;
  commentId: number;
  findings: readonly FindingState[];
  threads: readonly ReviewThread[];
}): FoundReply | Nothing {
  const thread = threads.find(({ comments }) =>
    comments.slice(1).some(({ id }) => id === commentId),
  );
  const [first, ...replies] = thread?.comments ?? [];
  const isOurs =
    first !== undefined && reviewBotLogins.includes(first.authorLogin);
  const findingId = isOurs ? readFindingMarker(first.body) : undefined;
  if (thread === undefined || findingId === undefined)
    return nothing("The comment is not a reply to a finding of this review.");
  const finding = findings.find(
    ({ commentId: posted, id }) => id === findingId && posted === first?.id,
  );
  if (finding === undefined || !isUnsettled(finding))
    return nothing("That finding is already settled.");

  const counts = ({ authorLogin, authorType }: ReviewThreadComment) =>
    authorType === "person" && canPush.has(authorLogin);
  const reply = replies.find(({ id }) => id === commentId);
  if (reply === undefined || !counts(reply))
    return nothing("The reply is not by a person who can push.");
  // One answer to everything they said, so it never argues twice at once.
  if (replies.findLast(counts) !== reply)
    return nothing("There is a newer reply, and its own run answers it.");
  const answers = replies.flatMap(({ authorLogin, body }) => {
    const answer = reviewBotLogins.includes(authorLogin)
      ? readAnswerMarker(body)
      : undefined;
    return answer === undefined ? [] : [answer];
  });
  return {
    answered: answers.find(({ replyId }) => replyId === commentId)?.kind,
    finding,
    hasHeld: answers.some(
      ({ kind, replyId }) => kind === "hold" && replyId !== commentId,
    ),
    thread,
    type: "found",
  };
}

/** The suggestions to fix, when the box in our own summary is still ticked by someone who can push. */
export function findSuggestions({
  canPush,
  summary,
  task: { commentId, tickedBy },
}: {
  canPush: ReadonlySet<string>;
  summary: Summary | undefined;
  task: Extract<ReviewTask, { type: "fix-all" }>;
}): { findings: FindingState[]; type: "found" } | Nothing {
  if (summary?.commentId !== commentId || !isFixAllTicked(summary.body))
    return nothing("The box is no longer ticked in this review's summary.");
  if (!canPush.has(tickedBy))
    return nothing("The person who ticked the box can't push.");
  const findings = (summary.state?.findings ?? []).filter(
    ({ level, needsAnswer, status }) =>
      level === "suggestion" && status === "open" && needsAnswer !== true,
  );
  return findings.length === 0
    ? nothing("There is no open suggestion to fix.")
    : { findings, type: "found" };
}
