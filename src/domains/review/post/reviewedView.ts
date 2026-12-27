import type { LaneDecision } from "~/core/review/lane.js";
import { findNotices, type Notice } from "~/core/review/notify.js";
import { isGeneratedFile } from "~/core/review/prompt/generatedFile.js";
import type { ReviewedView } from "~/core/review/render/summaryView.js";
import type { FindingState, Verdict } from "~/core/review/state.js";

import type { Conclusion } from "./conclusion.js";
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

export function noticesFor(
  { changedFiles, pullRequest }: ReviewInputs,
  rules: Conclusion["notify"],
): Notice[] {
  return findNotices({
    author: pullRequest.authorLogin,
    paths: changedFiles.flatMap(({ path, previousPath }) =>
      previousPath === undefined ? [path] : [path, previousPath],
    ),
    rules,
  });
}

export function describeReview(
  inputs: ReviewInputs,
  {
    comments,
    decision,
    findings,
    notify,
    verdict,
  }: Pick<Conclusion, "comments" | "findings" | "notify" | "verdict"> & {
    decision: LaneDecision;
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
  | "notices"
  | "risk"
  | "whereToLook"
> {
  const { changedFiles, isListCut } = inputs;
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
    notices: noticesFor(inputs, notify),
    risk: verdict.risk,
    whereToLook: verdict.whereToLook ?? [],
  };
}
