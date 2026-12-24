import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import type {
  ReviewedView,
  SummaryFinding,
} from "~/core/review/render/summaryView.js";
import { clipWords } from "~/core/review/render/words.js";
import type { FindingState, ReviewState } from "~/core/review/state.js";
import { isOurFinding } from "~/domains/review/pullRequest/otherThreads.js";

import type { FindingFixes } from "./chooseFixes.js";
import type { NewFinding } from "./chooseThreads.js";
import { joinThreads } from "./joinThreads.js";
import type { FindingsPlan } from "./planFindings.js";
import { postFindings } from "./postFindings.js";
import { settleFindings } from "./settleFindings.js";
import type { PostContext, ReviewInputs } from "./types.js";

const maxWhyWords = 25;

function toState(
  { finding: { file, fix, level, line, title, why }, id, joins }: NewFinding,
  {
    agreedIn,
    posted,
  }: { agreedIn: number | undefined; posted: number | undefined },
): FindingState {
  const [other] = joins?.thread.comments ?? [];
  const commentId = other?.id ?? posted;
  return {
    ...(agreedIn === undefined ? {} : { agreedIn }),
    ...(commentId === undefined
      ? { why: clipWords(why, maxWhyWords) }
      : { commentId }),
    file,
    id,
    level,
    line,
    ...(fix?.kind === "question" ? { needsAnswer: true } : {}),
    ...(other === undefined ? {} : { startedBy: other.authorLogin }),
    status: "open",
    title,
  };
}

/** Posts new findings, settles old ones, and answers all of them as they now stand. */
export async function updateFindings(
  context: PostContext,
  { changedFiles }: ReviewInputs,
  { fixes, plan }: { fixes: FindingFixes; plan: FindingsPlan },
): Promise<FindingState[]> {
  for (const id of plan.answeredByNobody)
    context.log(reviewPostMessages.answerWithoutReply(id));
  await settleFindings(context, plan.toSettle);
  const posted = await postFindings(
    context,
    plan.toPost.filter(({ joins }) => joins === undefined),
    { files: changedFiles, fixes },
  );
  const agreements = await joinThreads(context, plan.toPost, fixes);
  const isNew = new Set(plan.toPost.map(({ id }) => id));
  return [
    ...plan.known.filter(({ id }) => !isNew.has(id)),
    ...plan.toPost.map((one) =>
      toState(one, {
        agreedIn:
          agreements.get(one.id) ??
          one.joins?.thread.comments.findLast(isOurFinding)?.id,
        posted: posted.get(one.id),
      }),
    ),
  ];
}

export function toSummaryFinding(finding: FindingState): SummaryFinding {
  return { ...finding, needsAnswer: finding.needsAnswer ?? false };
}

export function openFindings(
  findings: readonly FindingState[],
  wanted: FindingState["level"],
): SummaryFinding[] {
  return findings
    .filter(({ level, status }) => level === wanted && status === "open")
    .map(toSummaryFinding);
}

export const ownSuggestions = (findings: readonly FindingState[]) =>
  openFindings(
    findings.filter(({ startedBy }) => startedBy === undefined),
    "suggestion",
  );

/** Only what a review has seen fixed since. */
export function lastFixOf(
  { lastFix }: ReviewState,
  findings: readonly FindingState[],
): ReviewedView["lastFix"] {
  return (
    lastFix && {
      commit: lastFix.commit,
      findings: findings
        .filter(
          ({ id, status }) =>
            status === "fixed" && lastFix.findings.includes(id),
        )
        .map(toSummaryFinding),
    }
  );
}
