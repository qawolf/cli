import type { ReviewAbilities } from "~/core/review/render/finding.js";
import type { LinkBase } from "~/core/review/render/links.js";
import type { ChangedFile } from "~/core/review/changedFile.js";
import type { ReviewApp } from "~/core/review/names.js";
import type { Summary } from "~/domains/review/pullRequest/readSummary.js";
import type {
  PullRequest,
  ReviewThread,
} from "~/domains/review/pullRequest/types.js";
import type { TeamReviewerAnswer } from "~/shell/github/requestTeamReviewer.js";
import type { GitHubClient } from "~/shell/github/types.js";

import type { Review } from "./readReviews.js";

export type ReviewInputs = {
  /** Who, of the people in the threads and reviews and whoever started this, can push. Only their words count. */
  canPush: ReadonlySet<string>;
  changedFiles: ChangedFile[];
  /** True when GitHub didn't list every file. */
  isListCut: boolean;
  pullRequest: PullRequest;
  reviews: Review[];
  /** Only the one that this review wrote. */
  summary: Summary | undefined;
  threads: ReviewThread[];
};

export type Approver = {
  github: GitHubClient;
  login: `${"github-actions" | ReviewApp}[bot]`;
};

export type Clients = {
  approvers: readonly Approver[];
  merge?: GitHubClient | undefined;
  /** Posts as the app that the repository has, or as github-actions without one. */
  posting: GitHubClient;
  /** The login's name in a check: an app's or `github-actions`. */
  postsAs: "github-actions" | ReviewApp;
  requestTeamReviewer?:
    | ((input: {
        pullNumber: number;
        team: string;
      }) => Promise<TeamReviewerAnswer>)
    | undefined;
  stopWaiting: () => void;
  wakesOnResolvedThreads?: boolean;
  /** The workflow's own token. The app can't read or write code, so this one does. */
  workflow: GitHubClient | undefined;
};

/** What every step of one run shares. */
export type PostContext = {
  abilities: ReviewAbilities;
  clients: Clients;
  /** Pushes fixes to the pull request's branch. Undefined when nothing may be fixed. */
  fixer: GitHubClient | undefined;
  links: LinkBase;
  log: (line: string) => void;
  mergeBase: string | undefined;
  /** Adds something that failed without stopping the rest. The run then exits with an error. */
  reportProblem: (problem: string) => void;
  /** `/repos/owner/name` */
  repositoryPath: string;
  runUrl: string;
  waitsForThreads: boolean;
};
