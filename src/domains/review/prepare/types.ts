import type { PromptProfile } from "~/core/review/prompt/profile.js";
import type { CheckResult, ReviewResult } from "~/core/review/result.js";
import type { PullRequestRef } from "~/domains/review/pullRequest/types.js";
import type { Fs } from "~/shell/fs.js";

import type { GitDeps } from "./git.js";
import type { RunnerEnv } from "./runnerEnv.js";

export type ReviewOptions = {
  isBaseChanged: boolean;
  isWholeReviewAskedFor: boolean;
  profile?: PromptProfile | undefined;
  skill: string;
};

export type PrepareInput = {
  /** Where everything the agent needs is written. */
  folder: string;
  fs: Fs;
  git: GitDeps;
  ref: PullRequestRef;
  runner: RunnerEnv;
};

export type Prepared =
  | { reason: string; type: "nothing" }
  | {
      headSha: string;
      mergeBase: string;
      prompt: string;
      result: CheckResult | ReviewResult | undefined;
      resultFile: string;
      type: "kept";
    }
  | {
      /** The commit the prompt is about. */
      headSha: string;
      mergeBase?: string;
      prompt: string;
      resultFile: string;
      type: "ready";
      /** For the log, such as `a full review`. */
      what: string;
    };
