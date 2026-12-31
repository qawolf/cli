import type { FakeCall } from "~/shell/github/fakeGitHub.testUtils.js";
import type { FakeTree } from "~/domains/review/pullRequest/fakeTree.testUtils.js";

export const headSha = "4e1c9d2".padEnd(40, "0");
export const mergeBase = "b45e0fc".padEnd(40, "0");
export const queueCommit = "9ae0e00".padEnd(40, "0");
export const repository = "acme/shop";
export const root = `/repos/${repository}`;

export type Comment = { body: string; id: number; login: string };
export type FakeReview = Comment & {
  commit: string;
  state: string;
};
type Thread = Comment & {
  file: string;
  isResolved: boolean;
  line: number;
  replies: Comment[];
  review?: number;
};
type Check = {
  app: string;
  body: Record<string, unknown>;
  commit: string;
  id: number;
};

/** What GitHub knows about pull request 12, which the author opened with a change to one file. */
export function makePullRequest() {
  return {
    allowsAutoMerge: true,
    author: "casey",
    autoMergeBy: "",
    base: "main",
    checks: [] as Check[],
    codeowners: "",
    /** What this workflow pushed, the oldest first. */
    commits: [] as {
      files: Record<string, string>;
      message: { body: string; headline: string };
    }[],
    /** The content of the files that a fix can change. */
    code: {} as Record<string, string>,
    comments: [] as Comment[],
    files: [
      {
        filename: "src/results.ts",
        patch: "@@ -38,2 +38,3 @@\n line 38\n+line 39\n+line 40",
        status: "modified",
      },
    ] as {
      filename: string;
      patch?: string;
      previous_filename?: string;
      status: string;
    }[],
    head: headSha,
    headRepository: repository,
    held: [] as { actor: string; commit: string; id: number }[],
    /** Who changed any file on the base branch, the newest first. */
    history: [] as string[],
    labels: [] as string[],
    isDraft: false,
    isLimited: (_call: FakeCall): boolean => false,
    losesApprovalAnswer: false,
    mergeBase,
    /** The commit GitHub shows in the merge queue. Empty when it isn't in one. */
    queueCommit,
    /** Runs right before GitHub takes a commit, such as a push by the author. */
    onCommit: () => {},
    reactions: [] as { by: string; comment: number; content: string }[],
    onSummary: () => {},
    onWait: () => {},
    /** Lines GitHub refuses although they look fine. */
    refusedLines: [] as number[],
    approvalRefusal: 422,
    refusesApprovalBy: [] as string[],
    refusesCheck: false,
    refusesDismissal: false,
    refusesDismissalBy: [] as string[],
    /** Handles GitHub won't let anyone request. */
    refusesReviewers: [] as string[],
    refusesReactions: false,
    refusesRelease: false,
    refusesReplies: false,
    refusesThreadReads: false,
    refusesToCommit: false,
    refusesToStart: false,
    released: [] as number[],
    repositoryLabels: [] as string[],
    requested: [] as string[],
    requiredChecks: [] as string[],
    requiresReview: true,
    requestEvents: [] as { by: string; handle: string }[],
    reviews: [] as FakeReview[],
    skill: "",
    /** The inputs of every run of the workflow that this one started. */
    started: [] as Record<string, string>[],
    state: "open" as "closed" | "open",
    threads: [] as Thread[],
    /** More files on the default branch, and symbolic links. */
    tree: {} as FakeTree,
    unchangedFiles: [] as string[],
  };
}
export type FakePullRequest = ReturnType<typeof makePullRequest>;
