import { cut, renderDiff, visibleText } from "~/core/review/learn/storyText.js";
import type { FindingState, ReviewState } from "~/core/review/state.js";
import { readChangedFiles } from "~/domains/review/pullRequest/readChangedFiles.js";
import {
  readPeoplesComments,
  readWhoCanPush,
} from "~/domains/review/pullRequest/readPeople.js";
import { readPullRequest } from "~/domains/review/pullRequest/readPullRequest.js";
import { readReviewThreads } from "~/domains/review/pullRequest/readReviewThreads.js";
import { readSummary } from "~/domains/review/pullRequest/readSummary.js";
import type {
  PullRequest,
  PullRequestRef,
  ReviewThreadComment,
} from "~/domains/review/pullRequest/types.js";
import type { GitHubAnswer } from "~/shell/github/types.js";

const maxTextLength = 4000;
const maxDescriptionLength = 10_000;

type Words = { by: "another person" | "the author"; text: string };

type PullRequestStory = {
  changedFiles: string[];
  comments: (Words & { file?: string; line?: number })[];
  description: string;
  findings: (Pick<FindingState, "file" | "level" | "line" | "status"> & {
    replies: Words[];
    text: string;
  })[];
  merged: boolean;
  title: string;
};

export type StoryRead = {
  diff: string;
  pullRequest: PullRequest;
  /** Undefined when the review never got to comment. */
  state: ReviewState | undefined;
  story: PullRequestStory;
};

/** What happened on a pull request, in the words of people who can push. */
export async function readPullRequestStory(
  ref: PullRequestRef,
): Promise<GitHubAnswer<StoryRead>> {
  const [pull, summary, threads, comments, files] = await Promise.all([
    readPullRequest(ref),
    readSummary(ref),
    readReviewThreads(ref),
    readPeoplesComments(ref),
    readChangedFiles(ref),
  ]);
  if (pull.type === "failed") return pull;
  if (summary.type === "failed") return summary;
  if (threads.type === "failed") return threads;
  if (comments.type === "failed") return comments;
  if (files.type === "failed") return files;
  const replies = threads.data.flatMap((thread) =>
    thread.comments.filter(({ authorType }) => authorType === "person"),
  );
  const canPush = await readWhoCanPush({
    ...ref,
    logins: [...replies, ...comments.data].map(
      ({ authorLogin }) => authorLogin,
    ),
  });
  if (canPush.type === "failed") return canPush;

  /** Nothing for a bot, for someone who can't push, and for no words at all. */
  function wordsOf({
    authorLogin,
    authorType = "person",
    body,
  }: Pick<ReviewThreadComment, "authorLogin" | "body"> &
    Partial<ReviewThreadComment>): Words[] {
    const text = cut(visibleText(body), maxTextLength);
    const counts =
      authorType === "person" &&
      canPush.type === "ok" &&
      canPush.data.has(authorLogin);
    if (!counts || text === "") return [];
    const isAuthor =
      pull.type === "ok" && authorLogin === pull.data.authorLogin;
    return [{ by: isAuthor ? "the author" : "another person", text }];
  }

  const { body, isMerged, title } = pull.data;
  const state = summary.data?.state;
  return {
    data: {
      diff: renderDiff(files.data.files),
      pullRequest: pull.data,
      state,
      story: {
        changedFiles: files.data.files.map(({ path }) => path),
        comments: [
          ...comments.data.flatMap(wordsOf),
          // A reply to a bot is about what the bot said. Ours are with the findings.
          ...threads.data
            .filter((thread) => thread.comments[0]?.authorType === "person")
            .flatMap(({ comments: said, line, path: file }) =>
              said.flatMap(wordsOf).map((words) => ({
                ...words,
                file,
                ...(line === undefined ? {} : { line }),
              })),
            ),
        ],
        description: cut(visibleText(body), maxDescriptionLength),
        findings: (state?.findings ?? []).map(
          ({ commentId, file, level, line, status, title: name }) => {
            const [first, ...answers] =
              commentId === undefined
                ? []
                : (threads.data.find(
                    ({ comments: [one] }) => one?.id === commentId,
                  )?.comments ?? []);
            return {
              file,
              level,
              line,
              replies: answers.flatMap(wordsOf),
              status,
              text: cut(visibleText(first?.body) || name, maxTextLength),
            };
          },
        ),
        merged: isMerged,
        title,
      },
    },
    type: "ok",
  };
}
