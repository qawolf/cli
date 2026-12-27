import type { AutoMerge } from "~/core/review/autoMerge.js";
import type { Comments } from "~/core/review/comments.js";
import type { Notify } from "~/core/review/notify.js";
import type { FindingState, LastLook, Verdict } from "~/core/review/state.js";
import type { PreparedFixes } from "~/domains/review/fix/prepareFixes.js";

export type Conclusion = {
  alwaysSlow: readonly string[];
  autoMerge: AutoMerge;
  checkedComments?: readonly string[] | undefined;
  comments: Comments;
  /** As they now stand. */
  findings: FindingState[];
  /** Pushed last, once the summary says so. */
  fix?: PreparedFixes | undefined;
  lastLook: LastLook | undefined;
  /** False with `--no-approve`. */
  mayApprove: boolean;
  notify: Notify["rules"];
  /** Why the pull request is no longer the change that was read, if so. */
  readMove: () => Promise<string | undefined>;
  skillPaths: readonly string[];
  verdict: Verdict;
};
