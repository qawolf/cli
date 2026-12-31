import { neutraliseLine } from "./neutralise.js";
import type { ReviewedView, SummaryReviewer } from "./summaryView.js";
import { clipWords, continueSentence, endSentence } from "./words.js";

const zeroWidth = "\u200b";

/** Reads the same as `@name`, and pings nobody: it isn't their turn yet. */
const quietMention = (handle: string) => `@${zeroWidth}${handle}`;

const whoApproves: Record<ReviewedView["approval"], string> = {
  fine: "",
  off: " This review doesn’t approve here, so the approval comes from someone else.",
  refused: " GitHub didn’t let this review approve it, so a person has to.",
};

export const isWaitingOnSuggestions = ({
  blocking,
  lane,
  reviewer,
  suggestionsBeforeReviewer,
}: ReviewedView): boolean =>
  lane === "slow" &&
  blocking.length === 0 &&
  reviewer?.reason !== "approved" &&
  suggestionsBeforeReviewer > 0;

export function renderHowToSettle({ abilities }: ReviewedView): string {
  return abilities.answersReplies
    ? "Push a fix, reply to a suggestion, or resolve its thread."
    : "Push a fix, or resolve the suggestion’s thread.";
}

export function renderLane(view: ReviewedView): string {
  const { blocking, lane, reviewer } = view;
  const reason = neutraliseLine(
    continueSentence(clipWords(view.laneReason, lane === "fast" ? 13 : 20)),
  );
  const once = `once ${blocking.length === 1 ? "this is" : "these are"} fixed.`;
  const merges = view.mergesItself
    ? " It merges by itself once every required check and approval is in."
    : "";
  if (lane === "fast") {
    if (blocking.length > 0)
      return view.approval === "off"
        ? `**Fast:** ready for its approval ${once}`
        : `**Fast:** no reviewer needed ${once}`;
    return `**Fast:** ${endSentence(reason)}${whoApproves[view.approval]}${merges}`;
  }
  const who = reviewer ? quietMention(reviewer.handle) : "a person";
  if (blocking.length > 0)
    return `**Slow:** ${reason}, so ${who} reviews it ${once}`;
  if (isWaitingOnSuggestions(view)) {
    const isOne = view.suggestionsBeforeReviewer === 1;
    return `**Slow:** ${reason}, so ${who} reviews it once ${isOne ? "this suggestion is" : "these suggestions are"} settled.${merges}`;
  }
  const risk =
    view.risk === undefined || reviewer?.reason === "approved"
      ? ""
      : ` ${endSentence(neutraliseLine(clipWords(view.risk, 20)))}`;
  return `**Slow:** ${endSentence(reason)}${risk}${merges}`;
}

const whyThisReviewer: Record<SummaryReviewer["reason"], string | undefined> = {
  approved: undefined,
  "asked-before": undefined,
  codeowner: "They own this code in CODEOWNERS.",
  named: "They own this code.",
  recent: "They changed this code last.",
};

export function renderReviewer({
  reviewer,
  reviewerRefused,
}: ReviewedView): string | undefined {
  const refused = `GitHub didn’t let this review request ${reviewer ? "them" : "the owner"}, so request ${reviewer ? "them" : "a reviewer"} yourself.`;
  if (reviewer === undefined)
    return reviewerRefused
      ? refused
      : "This review found nobody to ask, so request a reviewer yourself.";
  const why = whyThisReviewer[reviewer.reason];
  return (
    [why, reviewerRefused ? refused : undefined]
      .filter((part) => part !== undefined)
      .join(" ") || undefined
  );
}
