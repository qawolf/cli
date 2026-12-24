import {
  type PersonComment,
  readPeoplesComments,
  readWhoCanPush,
} from "~/domains/review/pullRequest/readPeople.js";
import { readReviewThreads } from "~/domains/review/pullRequest/readReviewThreads.js";
import type {
  PullRequestRef,
  ReviewThread,
} from "~/domains/review/pullRequest/types.js";

import { dataOf } from "./failure.js";
import { peopleIn } from "./openFindings.js";

export type Conversation = {
  canPush: ReadonlySet<string>;
  comments: readonly PersonComment[];
  threads: readonly ReviewThread[];
};

export async function readConversation(
  ref: PullRequestRef,
): Promise<Conversation> {
  const threads = dataOf(await readReviewThreads(ref), "read the threads");
  const comments = dataOf(
    await readPeoplesComments(ref),
    "read the conversation",
  );
  const logins = [
    ...peopleIn(threads),
    ...comments.map(({ authorLogin }) => authorLogin),
  ];
  const canPush = dataOf(
    await readWhoCanPush({ ...ref, logins }),
    "read who can push",
  );
  return { canPush, comments, threads };
}
