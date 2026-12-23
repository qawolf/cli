import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { findingIdOf } from "~/core/review/findingId.js";
import { findingsThatLeft } from "~/core/review/findingsThatLeft.js";
import type { Finding, ReviewResult } from "~/core/review/result.js";
import type { FindingState } from "~/core/review/state.js";
import type { ReviewThread } from "~/domains/review/pullRequest/types.js";

import { recoverFindings } from "./recoverFindings.js";
import type { ReviewInputs } from "./types.js";

export type NewFinding = { finding: Finding; id: string };
export type SettledFinding = {
  finding: FindingState;
  how: "answered" | "fixed" | "left";
  note: string;
  /** The reply this answers, when it isn't a new review that settles it. */
  replyTo?: number | undefined;
  thread: ReviewThread | undefined;
};

export type FindingsPlan = {
  /** Called answered by the agent, with no reply from someone who can push. They stay open. */
  answeredByNobody: string[];
  /** What is known before the new ones are posted. */
  known: FindingState[];
  /** What the agent reported in this run, by id. */
  reported: ReadonlyMap<string, Finding>;
  toPost: NewFinding[];
  toSettle: SettledFinding[];
};

type Conversation = Pick<ReviewInputs, "canPush" | "threads">;

const threadOf = (
  { commentId }: FindingState,
  threads: Conversation["threads"],
): ReviewThread | undefined =>
  threads.find(
    ({ comments }) => commentId !== undefined && comments[0]?.id === commentId,
  );

function planSettled(
  known: readonly FindingState[],
  settled: NonNullable<ReviewResult["settled"]>,
  { canPush, threads }: Conversation,
): Pick<FindingsPlan, "answeredByNobody" | "toSettle"> {
  const toSettle = new Map<string, SettledFinding>();
  const answeredByNobody: string[] = [];
  for (const { how, id, note } of settled) {
    const finding = known.find((one) => one.id === id);
    if (finding?.status !== "open" && finding?.status !== "disputed") continue;
    const thread = threadOf(finding, threads);
    const hasReply =
      thread?.comments.some(
        ({ authorLogin, authorType }) =>
          authorType === "person" && canPush.has(authorLogin),
      ) ?? false;
    if (how === "answered" && !hasReply) answeredByNobody.push(finding.id);
    else toSettle.set(id, { finding, how, note, thread });
  }
  return { answeredByNobody, toSettle: [...toSettle.values()] };
}

/** Decides what to post and what to settle, so a second run finds nothing left to do. */
export function planFindings(
  { canPush, changedFiles, isListCut, threads }: ReviewInputs,
  {
    previous,
    result,
  }: { previous: readonly FindingState[]; result: ReviewResult },
): FindingsPlan {
  const reported = new Map<string, Finding>();
  for (const finding of result.findings) {
    const id = findingIdOf(finding);
    if (!reported.has(id) || finding.level === "blocking")
      reported.set(id, finding);
  }
  const recovered = recoverFindings(previous, threads);
  // Found again in this commit, so it isn't settled, whatever else the agent says.
  const settled = (result.settled ?? []).filter(({ id }) => !reported.has(id));
  const left = findingsThatLeft({
    files: changedFiles,
    findings: recovered,
    isListCut,
  }).filter(({ id }) => !reported.has(id));
  const still = recovered.filter((finding) => !left.includes(finding));
  const { answeredByNobody, toSettle: settledByAgent } = planSettled(
    still,
    settled,
    { canPush, threads },
  );
  const toSettle = [
    ...settledByAgent,
    ...left.map(
      (finding): SettledFinding => ({
        finding,
        how: "left",
        note: reviewPostMessages.fileLeft,
        thread: threadOf(finding, threads),
      }),
    ),
  ];

  const known = recovered.map((finding): FindingState => {
    const done = toSettle.find((one) => one.finding.id === finding.id);
    if (done)
      return {
        ...finding,
        status: done.how === "answered" ? "answered" : "fixed",
      };
    const again = reported.get(finding.id);
    if (again === undefined || finding.status !== "open") return finding;
    // A blocking finding never turns into a suggestion without being settled.
    const level = finding.level === "blocking" ? "blocking" : again.level;
    return { ...finding, level, line: again.line };
  });
  const isPosted = (id: string) =>
    known.some((one) => one.id === id && one.status !== "fixed");
  const toPost = [...reported]
    .filter(([id]) => !isPosted(id))
    .map(([id, finding]) => ({ finding, id }));
  return { answeredByNobody, known, reported, toPost, toSettle };
}
