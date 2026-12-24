import { cut } from "~/core/review/learn/storyText.js";
import { plainText } from "~/core/review/plainText.js";
import { isTeamReply } from "~/domains/review/pullRequest/isTeamReply.js";
import { threadsByOthers } from "~/domains/review/pullRequest/otherThreads.js";
import type { PersonComment } from "~/domains/review/pullRequest/readPeople.js";
import type {
  ReviewThread,
  ReviewThreadComment,
} from "~/domains/review/pullRequest/types.js";

const maxTextLength = 1500;

type Words = { from: string; text: string };
type OtherComment = Words & {
  file?: string;
  id?: string;
  isResolved?: boolean;
  line?: number;
  replies?: Words[];
  wasChecked?: true;
};

const wordsOf = ({
  authorLogin,
  body,
}: Pick<ReviewThreadComment, "authorLogin" | "body">): Words => ({
  from: `@${authorLogin}`,
  text: cut(plainText(body), maxTextLength),
});

export function listOtherComments({
  canPush,
  checked,
  comments,
  joined,
  threads,
}: {
  canPush: ReadonlySet<string>;
  checked: readonly string[];
  comments: readonly PersonComment[];
  joined: ReadonlySet<number | undefined>;
  threads: readonly ReviewThread[];
}): OtherComment[] {
  const isOnTheTeam = isTeamReply(canPush);
  const fromThreads = threadsByOthers(threads, canPush).flatMap(
    ({ comments: [first, ...replies], isResolved, line, path }) =>
      first === undefined || joined.has(first.id)
        ? []
        : [
            {
              ...wordsOf(first),
              file: path,
              id: String(first.id),
              isResolved,
              ...(line === undefined ? {} : { line }),
              replies: replies
                .filter(
                  (reply) => reply.authorType === "bot" || isOnTheTeam(reply),
                )
                .map(wordsOf),
              ...(checked.includes(String(first.id))
                ? { wasChecked: true as const }
                : {}),
            },
          ],
  );
  const fromTheConversation = comments
    .filter(({ authorLogin }) => canPush.has(authorLogin))
    .map(wordsOf);
  return [...fromThreads, ...fromTheConversation].filter(
    ({ text }) => text !== "",
  );
}
