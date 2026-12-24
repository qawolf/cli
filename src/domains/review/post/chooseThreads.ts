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
  threads: readonly ReviewThread[],
): Joined | undefined {
  const named = threads.find(
    (thread) => String(idOf(thread)) === finding.sameAs,
  );
  if (named !== undefined) return { isNamedByAgent: true, thread: named };
  const alike = threads.find(
    ({ comments: [first], isResolved, line, path }) =>
      !isResolved &&
      isSameProblem(
        { ...finding, text: wordsOf(finding) },
        { file: path, line, text: first?.body ?? "" },
      ),
  );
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
    const joins = findThread(finding, others);
    if (joins === undefined) return [{ finding, id }];
    const threadId = idOf(joins.thread);
    const isBlocking = finding.level === "blocking";
    const wasSaid = known.some(
      (one) =>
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
