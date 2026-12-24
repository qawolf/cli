import type { Comments } from "~/core/review/comments.js";
import type { LaneDecision } from "~/core/review/lane.js";
import { isGeneratedFile } from "~/core/review/prompt/generatedFile.js";
import type { ReviewedView } from "~/core/review/render/summaryView.js";
import type { FindingState, Verdict } from "~/core/review/state.js";

import type { ReviewInputs } from "./types.js";

function bugsIn(findings: readonly FindingState[]): ReviewedView["bugs"] {
  if (findings.length === 0) return "none-found";
  const isSettled = findings.every(
    ({ status }) => status === "fixed" || status === "answered",
  );
  return isSettled ? "none-left" : "left";
}

function evidenceFor(
  { evidence = [], lane: agentLane }: Verdict,
  { file, lane, reason }: LaneDecision,
): ReviewedView["evidence"] {
  const isExplained = evidence.some(({ needsPerson }) => needsPerson);
  if (lane === agentLane || isExplained) return evidence;
  return [
    {
      file,
      needsPerson: true,
      rule: file === undefined ? "Built into this review" : "Always Slow",
      why: reason,
    },
    ...evidence,
  ];
}

export function describeReview(
  { changedFiles, isListCut }: ReviewInputs,
  {
    comments,
    decision,
    findings,
    verdict,
  }: {
    comments: Comments;
    decision: LaneDecision;
    findings: readonly FindingState[];
    verdict: Verdict;
  },
): Pick<
  ReviewedView,
  | "bugs"
  | "changedPaths"
  | "comments"
  | "evidence"
  | "filesToReview"
  | "lane"
  | "laneReason"
  | "risk"
  | "whereToLook"
> {
  const changedPaths = changedFiles.map(({ path }) => path);
  return {
    bugs: bugsIn(findings),
    changedPaths,
    comments,
    evidence: evidenceFor(verdict, decision),
    filesToReview: isListCut
      ? undefined
      : changedPaths.filter((path) => !isGeneratedFile(path)).length,
    lane: decision.lane,
    laneReason: decision.reason,
    risk: verdict.risk,
    whereToLook: verdict.whereToLook ?? [],
  };
}
