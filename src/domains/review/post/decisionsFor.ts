import type { SummaryDecision } from "~/core/review/render/summaryView.js";
import { isUpToPerson } from "~/core/review/secondLook.js";
import type { FindingState } from "~/core/review/state.js";

import { threadOf } from "./planFindings.js";
import type { ReviewInputs } from "./types.js";
import { toSummaryFinding } from "./updateFindings.js";

export function decisionsFor(
  { threads }: Pick<ReviewInputs, "threads">,
  findings: readonly FindingState[],
): SummaryDecision[] {
  return findings.filter(isUpToPerson).map((finding) => {
    const reply = threadOf(finding, threads)?.comments.find(
      ({ id }) => id === finding.leftToPersonIn,
    );
    return {
      ...toSummaryFinding(finding),
      said: reply && {
        by: reply.authorLogin,
        commentId: reply.id,
        text: reply.body,
      },
    };
  });
}
