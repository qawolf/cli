import type { Lane } from "~/core/review/result.js";
import type {
  FindingState,
  LastLook,
  ReviewState,
  Verdict,
} from "~/core/review/state.js";

const newestMarks = (marks: readonly string[]) => [
  ...new Map(marks.map((mark) => [mark.split(":")[0], mark])).values(),
];

export function nextState({
  autoMergeBy,
  before,
  checkedComments = [],
  findings,
  lane,
  lastLook,
  reviewedBaseBranch,
  reviewedCommit,
  reviewedMergeBase,
  verdict,
}: {
  autoMergeBy: string | undefined;
  before: ReviewState;
  checkedComments: readonly string[] | undefined;
  findings: FindingState[];
  lane: Lane;
  lastLook: LastLook | undefined;
  reviewedBaseBranch: string;
  reviewedCommit: string;
  reviewedMergeBase: string | undefined;
  verdict: Verdict;
}): ReviewState {
  return {
    autoMergeBy,
    checkedComments: newestMarks([
      ...(before.checkedComments ?? []),
      ...checkedComments,
    ]),
    findings,
    fixPasses: before.fixPasses,
    lane,
    lastFix: before.lastFix,
    lastLook,
    lessons: before.lessons,
    reviewedBaseBranch,
    reviewedCommit,
    reviewedMergeBase,
    verdict: {
      evidence: verdict.evidence,
      lane: verdict.lane,
      laneReason: verdict.laneReason,
      owners: verdict.owners,
      risk: verdict.risk,
      whereToLook: verdict.whereToLook,
    },
    version: 1,
  };
}
