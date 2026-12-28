import { emptyReviewState, type ReviewState } from "~/core/review/state.js";

import { answerGraphql, makePullRequest } from "./prepare.testUtils.js";
import { runGit } from "./repository.testUtils.js";

type Answer = { body: unknown };

const listedFile = (filename: string) => ({
  additions: 1,
  deletions: 0,
  filename,
  patch: "@@ -1 +1,2 @@\n one\n+two",
  status: "modified",
});

export function threadsWith(nodes: readonly object[]): Answer {
  const pageInfo = { endCursor: "end", hasNextPage: false };
  const reviewThreads = { nodes, pageInfo };
  return { body: { data: { repository: { pullRequest: { reviewThreads } } } } };
}

/** A pull request that had its review, and what the next push to it is prepared as. */
export async function makeReviewedPullRequest(root: string) {
  const made = await makePullRequest(root);
  const { first, forkPoint, prepare, pullRequest, repository } = made;
  const git = (...args: string[]) => runGit(repository.work, ...args);

  async function reviewPush({
    compared,
    files = ["src/a.ts"],
    mergeBase = forkPoint,
    state = {},
    threads = threadsWith([]),
    ...options
  }: {
    compared?: Answer;
    files?: readonly string[];
    mergeBase?: string;
    state?: Partial<ReviewState>;
    threads?: Answer;
  } & Pick<
    NonNullable<Parameters<typeof prepare>[0]>,
    "codingAgent" | "env" | "eventName" | "payload"
  > = {}) {
    await repository.pushPullRequest();
    const head = { ...pullRequest.head, sha: await git("rev-parse", "HEAD") };
    const base = "/repos/acme/shop";
    const { output, read, result } = await prepare({
      ...options,
      handlers: {
        [`GET ${base}/compare/b...${head.sha}`]: {
          body: { merge_base_commit: { sha: mergeBase } },
        },
        [`GET ${base}/compare/${forkPoint}...${mergeBase}`]: {
          body: { status: "ahead" },
        },
        [`GET ${base}/collaborators/sam/permission`]: {
          body: { permission: "write", user: { login: "sam" } },
        },
        [`GET ${base}/pulls/12`]: { body: { ...pullRequest, head } },
        [`GET ${base}/pulls/12/files`]: { body: files.map(listedFile) },
        "POST /graphql": answerGraphql(threads, compared),
      },
      state: {
        ...emptyReviewState,
        lane: "fast",
        reviewedBaseBranch: "main",
        reviewedCommit: first,
        reviewedMergeBase: forkPoint,
        ...state,
      },
    });
    return {
      output,
      prompt: (await read("prompt.md")) ?? "",
      read,
      result,
      since: await read("changes-since-last-review.patch"),
    };
  }
  return { ...made, git, reviewPush };
}
