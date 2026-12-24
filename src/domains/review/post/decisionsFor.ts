import type { SummaryDecision } from "~/core/review/render/summaryView.js";
import { isUpToPerson } from "~/core/review/secondLook.js";
import type { FindingState } from "~/core/review/state.js";
import { isTeamReply } from "~/domains/review/pullRequest/isTeamReply.js";

import { threadOf } from "./planFindings.js";
import type { ReviewInputs } from "./types.js";
import { toSummaryFinding } from "./updateFindings.js";

export function decisionsFor(
  {
    canPush,
    pullRequest: { authorLogin: author },
    threads,
  }: Pick<ReviewInputs, "canPush" | "pullRequest" | "threads">,
  findings: readonly FindingState[],
): SummaryDecision[] {
  return findings.filter(isUpToPerson).map((finding) => {
    const replies =
      threadOf(finding, threads)?.comments.filter(isTeamReply(canPush)) ?? [];
    const reply =
      replies.findLast(({ authorLogin }) => authorLogin === author) ??
      replies.at(-1);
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
