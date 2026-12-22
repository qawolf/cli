import type { Finding, ReviewResult } from "~/core/review/result.js";

export const twiceSaved: Finding = {
  file: "src/results.ts",
  fix: {
    edits: [{ endLine: 1, file: "src/db.ts", replacement: "x", startLine: 1 }],
    kind: "edits",
    summary: "Save one result per run and flow.",
  },
  level: "blocking",
  line: 39,
  steps: "1. A flow fails.\n2. The worker restarts.",
  title: "A retried run saves the same result twice",
  why: "If a worker restarts right after saving, the step runs again.",
};
export const weakTest: Finding = {
  file: "src/results.ts",
  fix: {
    edits: [
      {
        endLine: 40,
        file: "src/results.ts",
        replacement: "expect(results).toHaveLength(1);",
        startLine: 40,
      },
    ],
    kind: "edits",
    summary: "Count them.",
  },
  level: "suggestion",
  line: 40,
  title: "This test passes even if the result is saved twice",
  why: "It checks that something was saved, not that only one result was.",
};

export const makeResult = (
  changes: Partial<ReviewResult> = {},
): ReviewResult => ({
  findings: [],
  lane: "fast",
  laneReason: "It only changes a message.",
  version: 1,
  ...changes,
});

export const slowResult = makeResult({
  lane: "slow",
  laneReason: "It changes how results are saved.",
  risk: "If it’s wrong, a run that passed could show as failed.",
  whereToLook: [
    { file: "src/results.ts", line: 39, note: "Saves one result per flow." },
  ],
});
