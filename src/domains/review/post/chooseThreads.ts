import type { Finding } from "~/core/review/result.js";
import { isSameProblem } from "~/core/review/sameProblem.js";
import { isUnsettled } from "~/core/review/secondLook.js";
import type { FindingState } from "~/core/review/state.js";
import { threadsByOthers } from "~/domains/review/pullRequest/otherThreads.js";
import type { ReviewThread } from "~/domains/review/pullRequest/types.js";

import type { ReviewInputs } from "./types.js";

export type NewFinding = {
  finding: Finding;
  id: string;
  joins?: { isNamedByAgent: boolean; thread: ReviewThread };
};

type Joined = NonNullable<NewFinding["joins"]>;

const idOf = ({ comments: [first] }: ReviewThread) => first?.id;

const wordsOf = ({ fix, title, why }: Finding) =>
  `${title}. ${why} ${fix?.kind === "edits" ? fix.summary : ""}`;

function findThread(
  finding: Finding,
  {
    before,
    known,
    others,
  }: {
    before: FindingState | undefined;
    known: readonly FindingState[];
    others: readonly ReviewThread[];
  },
): Joined | undefined {
  const joined = others.find(
    (thread) => before !== undefined && idOf(thread) === before.commentId,
  );
  if (joined !== undefined) return { isNamedByAgent: false, thread: joined };
  const named = others.find(
    (thread) => String(idOf(thread)) === finding.sameAs?.split(":")[0],
  );
  if (named !== undefined) return { isNamedByAgent: true, thread: named };
  const alike = others.find((thread) => {
    const { comments, isResolved, line, path } = thread;
    const isJoined = known.some(({ commentId }) => commentId === idOf(thread));
    return (
      !isResolved &&
      !isJoined &&
      isSameProblem(
        { ...finding, text: wordsOf(finding) },
        { file: path, line, text: comments[0]?.body ?? "" },
      )
    );
  });
  return alike && { isNamedByAgent: false, thread: alike };
}

export function chooseThreads(
  findings: readonly NewFinding[],
  {
    canPush,
    known,
    threads,
  }: Pick<ReviewInputs, "canPush" | "threads"> & {
    known: readonly FindingState[];
  },
): NewFinding[] {
  const others = threadsByOthers(threads, canPush);
  const taken = new Set<number | undefined>();
  return findings.flatMap(({ finding, id }): NewFinding[] => {
    const before = known.find((one) => one.id === id);
    const joins = findThread(finding, { before, known, others });
    if (joins === undefined) return [{ finding, id }];
    const threadId = idOf(joins.thread);
    const isBlocking = finding.level === "blocking";
    const wasSaid = known.some(
      (one) =>
        one !== before &&
        one.commentId === threadId &&
        (!isBlocking || (one.level === "blocking" && isUnsettled(one))),
    );
    if (wasSaid || (joins.thread.isResolved && !isBlocking)) return [];
    if (joins.thread.isResolved || taken.has(threadId))
      return [{ finding, id }];
    taken.add(threadId);
    return [{ finding, id, joins }];
  });
}

export const isOnlyThumbsUp = ({ level, startedBy }: FindingState): boolean =>
  level === "suggestion" && startedBy !== undefined;
