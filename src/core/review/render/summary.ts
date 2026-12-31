import { reviewAgainCommand } from "~/core/review/reviewRequest.js";
import { type ReviewState, renderStateBlock } from "~/core/review/state.js";

import { headingOf } from "./heading.js";
import { shortCommit } from "./links.js";
import {
  answersReviewRequestsMarker,
  summaryMarker,
  waitsForThreadsMarker,
} from "./markers.js";
import { renderBugs, renderEvidence } from "./summaryEvidence.js";
import {
  isWaitingOnSuggestions,
  renderHowToSettle,
  renderLane,
  renderReviewer,
} from "./summaryLane.js";
import { renderNotices } from "./summaryNotices.js";
import {
  renderDecisions,
  renderFindings,
  renderFixAll,
  renderLastFix,
  renderWhereToLook,
} from "./summaryParts.js";
import type { ReviewedView, SummaryLinks, SummaryView } from "./summaryView.js";

function partsOfReviewed(
  view: ReviewedView,
  links: SummaryLinks,
): (string | undefined)[] {
  const { abilities, blocking, isRestUnseen, lane, reviewer } = view;
  const isSuggestionsTurn = isWaitingOnSuggestions(view);
  const isReviewersTurn =
    lane === "slow" &&
    blocking.length === 0 &&
    reviewer?.reason !== "approved" &&
    !isSuggestionsTurn;
  const howToAnswer =
    abilities.answersReplies && blocking.length > 0
      ? " Reply to a finding to answer or disagree."
      : "";
  const whatWasRead = isRestUnseen ? "Checked these findings in" : "Reviewed";
  const whenTheRest = isRestUnseen
    ? " Your other new changes get their review once the blocking findings are settled."
    : "";
  return [
    renderFindings(view, links),
    renderLastFix(view, links),
    renderBugs(view),
    renderFixAll(view),
    isRestUnseen ? undefined : renderLane(view),
    isSuggestionsTurn ? renderHowToSettle(view) : undefined,
    renderDecisions(view, links),
    ...(isReviewersTurn
      ? [renderReviewer(view), renderWhereToLook(view, links)]
      : []),
    renderNotices(view.notices, reviewer?.handle),
    isRestUnseen ? undefined : renderEvidence(view, links),
    `<sub>${whatWasRead} ${shortCommit(links.headSha)}.${howToAnswer}${whenTheRest}</sub>`,
  ];
}

function partsOf(
  view: SummaryView,
  links: SummaryLinks,
): (string | undefined)[] {
  switch (view.type) {
    case "reviewing":
      return [
        "It takes about 5 minutes. Findings go on the lines they’re about.",
        renderNotices(view.notices),
        `<sub>Reviewing ${shortCommit(links.headSha)}.</sub>`,
      ];
    case "not-reviewed":
      return [
        `${view.problem} Read [the run’s log](${view.runUrl}), then run it again from there, or comment \`${reviewAgainCommand}\`.`,
        "**Slow:** a person has to approve it until the review runs.",
        renderNotices(view.notices),
      ];
    case "reviewed":
      return partsOfReviewed(view, links);
  }
}

/** The one comment, in Markdown, with what the next run needs hidden at the end. */
export function renderSummary({
  links,
  state,
  view,
}: {
  links: SummaryLinks;
  state: ReviewState;
  view: SummaryView;
}): string {
  const { icon, text } = headingOf(view);
  return [
    `${summaryMarker}\n### ${icon} ${text}`,
    ...partsOf(view, links),
    answersReviewRequestsMarker,
    view.type === "reviewed" && isWaitingOnSuggestions(view)
      ? waitsForThreadsMarker
      : undefined,
    renderStateBlock(state),
  ]
    .filter((part) => part !== undefined)
    .join("\n\n");
}
