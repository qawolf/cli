import type { Comments } from "~/core/review/comments.js";
import type { Lane } from "~/core/review/result.js";

import type { PromptProfile } from "./profile.js";

/** Where the agent finds each thing. Every path is absolute. */
export type PromptFiles = {
  changedFiles: string;
  /** Undefined when the change is already in the current folder, as on a laptop. */
  codeFolder: string | undefined;
  /** Undefined when the diff is too long. */
  diff: string | undefined;
  pullRequest: string;
  result: string;
};

/** Rule files that exist on the default branch, as paths inside the repository. */
export type RuleFiles = { nearby: readonly string[]; skill?: string };

export type EarlierFindings = {
  lastEvidence?: string | undefined;
  mayBeBack?: boolean;
  open: string | undefined;
  settled: string | undefined;
};

export type ReviewPromptInput = {
  comments: Comments;
  earlier: EarlierFindings;
  files: PromptFiles;
  isListCut: boolean;
  otherComments?: string | undefined;
  profile?: PromptProfile | undefined;
  rules: RuleFiles;
  /** Such as `pull request #12 in acme/shop`. Never the author's words. */
  subject: string;
};

export type SecondLook = {
  changesSince: string;
  isSmallPush: boolean;
  previousLane: Lane | undefined;
};
