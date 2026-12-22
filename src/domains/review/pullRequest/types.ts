import type { GitHubClient } from "~/shell/github/types.js";

/** What every reader in this folder needs to find a pull request. */
export type PullRequestRef = {
  github: GitHubClient;
  number: number;
  /** `owner/name` */
  repository: string;
};

export type PullRequest = {
  additions: number;
  authorLogin: string;
  baseRef: string;
  baseSha: string;
  body: string;
  deletions: number;
  /** False for a fork, and when the fork was deleted. */
  hasHeadInThisRepository: boolean;
  headRef: string;
  headSha: string;
  isAutoMergeOn: boolean;
  isDraft: boolean;
  isMerged: boolean;
  labels: string[];
  number: number;
  /** People only. A bot that was asked to review doesn't count. */
  requestedPeople: string[];
  /** Team slugs, without the organization. */
  requestedTeams: string[];
  state: "closed" | "open";
  title: string;
};

type CommentAuthorType = "bot" | "person";

export type ReviewThreadComment = {
  /** As in REST: an app's login ends in `[bot]`. */
  authorLogin: string;
  authorType: CommentAuthorType;
  body: string;
  createdAt: string;
  /** The id REST uses. */
  id: number;
};

export type ReviewThread = {
  /** Oldest first, at most 100. */
  comments: ReviewThreadComment[];
  id: string;
  isResolved: boolean;
  /** Missing when the thread is on a whole file, or on a line that is gone. */
  line?: number;
  path: string;
};
