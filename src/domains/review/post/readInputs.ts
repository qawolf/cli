import { readChangedFiles } from "~/domains/review/pullRequest/readChangedFiles.js";
import { readWhoCanPush } from "~/domains/review/pullRequest/readPeople.js";
import { readReviewThreads } from "~/domains/review/pullRequest/readReviewThreads.js";
import { readSummary } from "~/domains/review/pullRequest/readSummary.js";
import type {
  PullRequest,
  PullRequestRef,
} from "~/domains/review/pullRequest/types.js";

import { readReviews } from "./readReviews.js";
import { required } from "./required.js";
import type { ReviewInputs } from "./types.js";

/** Everything the posting step decides on, read from GitHub and not from the review job. */
export async function readInputs(
  ref: PullRequestRef,
  pullRequest: PullRequest,
  /** Someone else this run has to know about, such as who ticked the box. */
  others: readonly string[] = [],
): Promise<ReviewInputs> {
  const { files, isCut } = required(
    await readChangedFiles(ref),
    "list the changed files",
  );
  const threads = required(
    await readReviewThreads(ref),
    "list the review threads",
  );
  const reviews = required(await readReviews(ref), "list the reviews");
  const people = [
    ...others,
    ...threads.flatMap(({ comments }) =>
      comments.flatMap(({ authorLogin, authorType }) =>
        authorType === "person" ? [authorLogin] : [],
      ),
    ),
    ...reviews.flatMap(({ user }) =>
      user && user.type !== "Bot" ? [user.login] : [],
    ),
  ];
  return {
    canPush: required(
      await readWhoCanPush({ ...ref, logins: people }),
      "say who can push",
    ),
    changedFiles: files,
    isListCut: isCut,
    pullRequest,
    reviews,
    summary: required(
      await readSummary(ref),
      "list the pull request's comments",
    ),
    threads,
  };
}
