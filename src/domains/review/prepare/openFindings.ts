import { reviewBotLogins } from "~/core/review/names.js";
import { readAnswerMarker } from "~/core/review/render/markers.js";
import type { FindingState } from "~/core/review/state.js";
import { repliesToOurFinding } from "~/domains/review/pullRequest/otherThreads.js";
import type { ReviewThread } from "~/domains/review/pullRequest/types.js";

type Reply = { author: string; body: string };

export type FindingWithReplies = Pick<
  FindingState,
  "file" | "id" | "level" | "line" | "status" | "title"
> & {
  isThreadResolved: boolean;
  replies: Reply[];
  startedBy?: string;
  text: string;
};

const clean = (body: string) => body.replace(/<!--.*?-->\s*/g, "");

const textOf = (
  { title, why }: FindingState,
  posted: ReviewThread["comments"][number] | undefined,
) => (posted === undefined ? (why ?? title) : clean(posted.body));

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
  thread: ReviewThread,
  canPush: ReadonlySet<string>,
): Reply[] {
  return thread.comments
    .slice(1)
    .filter(
      ({ authorLogin, authorType }) =>
        authorType === "person" && canPush.has(authorLogin),
    )
    .map(({ authorLogin, body }) => ({ author: authorLogin, body }));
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
  return findings.some(({ commentId, startedBy }) => {
    const thread = threads.find(
      ({ comments: [first] }) =>
        commentId !== undefined && first?.id === commentId,
    );
    const comments =
      thread === undefined || startedBy === undefined
        ? (thread?.comments ?? [])
        : repliesToOurFinding(thread);
    const reply = comments.findLast(
      ({ authorLogin, authorType }) =>
        authorType === "person" && canPush.has(authorLogin),
    );
    const isAnswered = comments.some(
      ({ authorLogin, body }) =>
        reviewBotLogins.includes(authorLogin) &&
        readAnswerMarker(body)?.replyId === reply?.id,
    );
    return reply !== undefined && !isAnswered;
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
      replies: thread === undefined ? [] : repliesIn(thread, canPush),
      ...starterOf(finding),
      status,
      text: textOf(finding, thread?.comments[0]),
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
    const [first, ...replies] =
      threads.find(
        ({ comments }) =>
          commentId !== undefined && comments[0]?.id === commentId,
      )?.comments ?? [];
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
      text: textOf(finding, first),
      title,
    };
  });
}
