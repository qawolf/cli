import { reviewPostMessages } from "~/core/messages/reviewPost.js";
import { maxFixPasses } from "~/core/review/names.js";
import { renderAnswer } from "~/core/review/render/replies.js";
import { shortCommit } from "~/core/review/render/links.js";
import type { AnswerKind } from "~/core/review/render/markers.js";
import { isUpToPerson } from "~/core/review/secondLook.js";
import type { FindingState } from "~/core/review/state.js";
import {
  findReply,
  type FoundReply,
} from "~/domains/review/pullRequest/findRequest.js";

import { chooseFixes } from "./chooseFixes.js";
import { reopenThread } from "./reopenThread.js";
import { PostingError } from "./required.js";
import type { Answer, AnswerRequest } from "./runAnswer.js";
import { replyInThread, settleFindings } from "./settleFindings.js";

/** It argues once. After that a person decides, and a suggestion is the author's own choice. */
function kindOf(
  { action }: Exclude<Answer, { action: "none" }>,
  { finding, hasHeld }: FoundReply,
): AnswerKind {
  const isBlocking = finding.level === "blocking";
  if (action === "defer") return isBlocking ? "defer" : "settle";
  if (action !== "hold" || !hasHeld) return action;
  return isBlocking ? "dispute" : "settle";
}

export async function postReply(
  request: AnswerRequest,
  commentId: number,
): Promise<string> {
  const { concludeWith, context, inputs, readAnswers, review } = request;
  const { canPush, threads } = inputs;
  const { findings } = review;
  const found = findReply({ canPush, commentId, findings, threads });
  if (found.type === "nothing") return found.reason;
  const { answered, finding, thread } = found;
  // Already answered by a run that stopped after it: only the rest is left to do.
  const answer =
    answered === undefined
      ? (await readAnswers()).find(({ id }) => id === finding.id)
      : undefined;
  if (answer?.action === "none") return "The reply needs no answer.";
  const kind = answered ?? (answer && kindOf(answer, found));
  if (kind === undefined)
    throw new PostingError(
      reviewPostMessages.noAnswer("It names another finding."),
    );
  if (isUpToPerson(finding) && ["defer", "dispute", "hold"].includes(kind))
    return "A person already decides on that finding.";

  const said = reviewPostMessages.replyAnswered(kind);
  if (kind === "still-open") return said;
  const say = async (
    text: Omit<Parameters<typeof renderAnswer>[0], "replyTo">,
  ) => {
    if (answered === undefined && finding.commentId !== undefined)
      await replyInThread(
        context,
        finding.commentId,
        renderAnswer({ ...text, replyTo: commentId }),
      );
  };
  const withStatus = (status: FindingState["status"]) => {
    const changed = { ...finding, status };
    const now = isUpToPerson(changed)
      ? { ...changed, leftToPersonIn: commentId }
      : changed;
    return findings.map((one) => (one.id === finding.id ? now : one));
  };

  switch (kind) {
    case "defer":
    case "settle": {
      const how = kind === "defer" ? "deferred" : "answered";
      const isOwnChoice = kind === "settle" && answer?.action !== "settle";
      const note = isOwnChoice
        ? "It’s a suggestion, so you decide."
        : (answer?.note ?? "");
      await settleFindings(context, [
        { finding, how, note, replyTo: commentId, thread },
      ]);
      await concludeWith({ findings: withStatus(how) });
      return said;
    }
    case "hold":
      await say({ kind, note: answer?.note ?? "" });
      await reopenThread(context, { finding, thread });
      return said;
    case "dispute":
      await say({
        kind,
        opening: "A person decides this one, so this is in the Slow lane now.",
      });
      await concludeWith({ findings: withStatus("disputed") });
      return said;
    case "cant-fix":
      return said;
    case "fix":
      break;
  }

  if (answer?.action !== "fix") return said;
  const isOutOfPasses =
    finding.level === "blocking" && review.fixPasses >= maxFixPasses;
  const wanted = {
    edits: answer.edits,
    id: finding.id,
    summary: answer.note,
    title: finding.title,
  };
  const fix = isOutOfPasses
    ? undefined
    : await chooseFixes(context, request.onlyPeopleChange, [wanted]);
  if (fix === undefined) {
    const why = isOutOfPasses
      ? `I already pushed ${maxFixPasses} fixes here`
      : context.fixer === undefined
        ? "Fixes are turned off here"
        : "I can’t make this change by myself";
    await say({ kind: "cant-fix", opening: `${why}, so it’s yours to fix.` });
    return reviewPostMessages.replyAnswered("cant-fix");
  }
  // Open again if it was disputed, so the check waits for the fix.
  const outcome = await concludeWith({ findings: withStatus("open"), fix });
  if (outcome.type === "moved") return outcome.reason;
  if (outcome.commit !== undefined)
    await say({
      kind,
      note: answer.note,
      opening: `I pushed a fix in ${shortCommit(outcome.commit)}.`,
    });
  return reviewPostMessages.posted(outcome.heading, outcome.url);
}
