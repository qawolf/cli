import { reviewBotLogins } from "~/core/review/names.js";
import type { FindingState } from "~/core/review/state.js";
import { findReplyToAnswer } from "~/domains/review/pullRequest/findReplyToAnswer.js";
import { isTeamReply } from "~/domains/review/pullRequest/isTeamReply.js";
import { repliesSinceOurFinding } from "~/domains/review/pullRequest/otherThreads.js";
import type { ReviewThread } from "~/domains/review/pullRequest/types.js";

import { clean, textOf, wordsOf } from "./findingText.js";

type Reply = { author: string; body: string };

export type FindingWithReplies = Pick<
  FindingState,
  "file" | "id" | "level" | "line" | "status" | "title"
> & {
  isThreadResolved: boolean;
  lastReply?: number;
  replies: Reply[];
  startedBy?: string;
  text: string;
};

const starterOf = ({ startedBy }: FindingState) =>
  startedBy === undefined ? {} : { startedBy: `@${startedBy}` };

export function peopleIn(threads: readonly ReviewThread[]): string[] {
  return threads.flatMap(({ comments }) =>
    comments
      .filter(({ authorType }) => authorType === "person")
      .map(({ authorLogin }) => authorLogin),
  );
}

function repliesIn(
  thread: ReviewThread | undefined,
  canPush: ReadonlySet<string>,
): Pick<FindingWithReplies, "lastReply" | "replies"> {
  const replies =
    thread === undefined
      ? []
      : repliesSinceOurFinding(thread).filter(isTeamReply(canPush));
  const last = replies.at(-1);
  return {
    ...(last === undefined ? {} : { lastReply: last.id }),
    replies: replies.map(({ authorLogin, body }) => ({
      author: authorLogin,
      body,
    })),
  };
}

export function hasReplyToAnswer({
  canPush,
  findings,
  threads,
}: {
  canPush: ReadonlySet<string>;
  findings: readonly FindingState[];
  threads: readonly ReviewThread[];
}): boolean {
  return findings.some((finding) => {
    const thread = threads.find(
      ({ comments: [first] }) =>
        finding.commentId !== undefined && first?.id === finding.commentId,
    );
    return (
      thread !== undefined &&
      findReplyToAnswer(thread, { canPush, finding }) !== undefined
    );
  });
}

/** Pairs each finding with what people who can push replied in its thread. */
export function withReplies({
  canPush,
  findings,
  threads,
}: {
  canPush: ReadonlySet<string>;
  findings: readonly FindingState[];
  threads: readonly ReviewThread[];
}): FindingWithReplies[] {
  return findings.map((finding) => {
    const { commentId, file, id, level, line, status, title } = finding;
    const thread =
      commentId === undefined
        ? undefined
        : threads.find(({ comments }) => comments[0]?.id === commentId);
    return {
      file,
      id,
      isThreadResolved: thread?.isResolved ?? false,
      level,
      line,
      ...repliesIn(thread, canPush),
      ...starterOf(finding),
      status,
      text: textOf(finding, thread === undefined ? [] : wordsOf(thread)),
      title,
    };
  });
}

/** Each finding as it was posted, and what the review and people who can push said below it. */
export function withConversation({
  canPush,
  findings,
  threads,
}: {
  canPush: ReadonlySet<string>;
  findings: readonly FindingState[];
  threads: readonly ReviewThread[];
}) {
  return findings.map((finding) => {
    const { commentId, file, id, level, line, status, title } = finding;
    const thread = threads.find(
      ({ comments }) =>
        commentId !== undefined && comments[0]?.id === commentId,
    );
    const replies = thread?.comments.slice(1) ?? [];
    return {
      conversation: replies.flatMap(({ authorLogin, authorType, body }) => {
        if (reviewBotLogins.includes(authorLogin))
          return [{ body: clean(body), from: "you" }];
        return authorType === "person" && canPush.has(authorLogin)
          ? [{ body, from: `@${authorLogin}` }]
          : [];
      }),
      file,
      id,
      level,
      line,
      ...starterOf(finding),
      status,
      text: textOf(finding, thread?.comments.slice(0, 1) ?? []),
      title,
    };
  });
}
