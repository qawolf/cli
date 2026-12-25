import { pluralize } from "~/core/pluralize.js";
import { decideLane, type LaneDecision } from "~/core/review/lane.js";
import type { FindingState, Verdict } from "~/core/review/state.js";

import type { ReviewInputs } from "./types.js";

export function laneOf(
  { changedFiles, isListCut }: ReviewInputs,
  verdict: Verdict,
  {
    alwaysSlow,
    findings,
    skillPaths,
  }: {
    alwaysSlow: readonly string[];
    findings: readonly FindingState[];
    skillPaths: readonly string[];
  },
): LaneDecision {
  const isDisputed = findings.some(
    ({ level, status }) => level === "blocking" && status === "disputed",
  );
  if (isDisputed)
    return {
      lane: "slow",
      reason: "The author disagrees with a blocking finding.",
    };
  const deferred = findings.filter(({ status }) => status === "deferred");
  if (deferred.length > 0)
    return {
      lane: "slow",
      reason: `The author leaves ${pluralize(deferred.length, "blocking finding")} unfixed.`,
    };
  if (isListCut)
    return {
      lane: "slow",
      reason: "It changes more files than GitHub lists.",
    };
  const needsPerson =
    verdict.lane === "fast"
      ? verdict.evidence?.find((one) => one.needsPerson)
      : undefined;
  return decideLane({
    agentLane: needsPerson === undefined ? verdict.lane : "slow",
    agentReason: needsPerson?.why ?? verdict.laneReason,
    alwaysSlow,
    changedPaths: changedFiles.flatMap(({ path, previousPath }) =>
      previousPath === undefined ? [path] : [path, previousPath],
    ),
    skillPaths,
  });
}
