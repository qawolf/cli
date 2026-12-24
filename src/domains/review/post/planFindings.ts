import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { findingIdOf } from "~/core/review/findingId.js";
import type { Finding, ReviewResult } from "~/core/review/result.js";
import { isUnsettled, isUpToPerson } from "~/core/review/secondLook.js";
import type { FindingState } from "~/core/review/state.js";
import { isTeamReply } from "~/domains/review/pullRequest/isTeamReply.js";
import { repliesSinceOurFinding } from "~/domains/review/pullRequest/otherThreads.js";
import type { ReviewThread } from "~/domains/review/pullRequest/types.js";

import {
  chooseThreads,
  isOnlyThumbsUp,
  type NewFinding,
} from "./chooseThreads.js";
import type { ReviewInputs } from "./types.js";

export type SettledFinding = {
  finding: FindingState;
  how: "answered" | "deferred" | "fixed" | "left";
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

type Conversation = Pick<ReviewInputs, "canPush" | "pullRequest" | "threads">;

export const threadOf = (
  { commentId }: FindingState,
  threads: Conversation["threads"],
): ReviewThread | undefined =>
  threads.find(
    ({ comments }) => commentId !== undefined && comments[0]?.id === commentId,
  );

function planSettled(
  known: readonly FindingState[],
  settled: NonNullable<ReviewResult["settled"]>,
  { canPush, pullRequest: { authorLogin: author }, threads }: Conversation,
): Pick<FindingsPlan, "answeredByNobody" | "toSettle"> {
  const toSettle = new Map<string, SettledFinding>();
  const answeredByNobody: string[] = [];
  for (const { how: said, id, note } of settled) {
    const finding = known.find((one) => one.id === id);
    if (finding === undefined || !isUnsettled(finding)) continue;
    if (said === "deferred" && isUpToPerson(finding)) continue;
    const how =
      said === "deferred" && finding.level === "suggestion" ? "answered" : said;
    const thread = threadOf(finding, threads);
    const replies =
      thread === undefined
        ? []
        : repliesSinceOurFinding(thread).filter(isTeamReply(canPush));
    const reply =
      replies.findLast(({ authorLogin }) => authorLogin === author) ??
      replies.at(-1);
    if (how !== "fixed" && reply === undefined)
      answeredByNobody.push(finding.id);
    else
      toSettle.set(id, {
        finding,
        how,
        note,
        replyTo: how === "deferred" ? reply?.id : undefined,
        thread,
      });
  }
  return { answeredByNobody, toSettle: [...toSettle.values()] };
}

/** Decides what to post and what to settle, so a second run finds nothing left to do. */
export function planFindings(
  { canPush, pullRequest, threads }: Conversation,
  {
    leftPullRequest,
    previous,
    result,
  }: {
    leftPullRequest: readonly FindingState[];
    previous: readonly FindingState[];
    result: ReviewResult;
  },
): FindingsPlan {
  const reported = new Map<string, Finding>();
  for (const finding of result.findings) {
    const id = findingIdOf(finding);
    if (!reported.has(id) || finding.level === "blocking")
      reported.set(id, finding);
  }
  // Found again in this commit, so it isn't settled, whatever else the agent says.
  const settled = (result.settled ?? []).filter(({ id }) => !reported.has(id));
  const left = leftPullRequest.filter(({ id }) => !reported.has(id));
  const still = previous.filter((finding) => !left.includes(finding));
  const { answeredByNobody, toSettle: settledByAgent } = planSettled(
    still,
    settled,
    { canPush, pullRequest, threads },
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

  const known = previous.map((finding): FindingState => {
    const done = toSettle.find((one) => one.finding.id === finding.id);
    if (done)
      return {
        ...finding,
        ...(done.how === "deferred" ? { leftToPersonIn: done.replyTo } : {}),
        status: done.how === "left" ? "fixed" : done.how,
      };
    const again = reported.get(finding.id);
    if (again === undefined || finding.status !== "open") return finding;
    // A blocking finding never turns into a suggestion without being settled.
    const level = finding.level === "blocking" ? "blocking" : again.level;
    return { ...finding, level, line: again.line };
  });
  const isPosted = ([id, { level }]: [string, Finding]) =>
    previous.some((finding, index) => {
      const status = known[index]?.status;
      const needsWords =
        level === "blocking" &&
        (status === "answered" || isOnlyThumbsUp(finding));
      return finding.id === id && status !== "fixed" && !needsWords;
    });
  const isNew = [...reported]
    .filter((one) => !isPosted(one))
    .map(([id, finding]) => ({ finding, id }));
  const toPost = chooseThreads(isNew, { canPush, known, threads });
  return { answeredByNobody, known, reported, toPost, toSettle };
}
