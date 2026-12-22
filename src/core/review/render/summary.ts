import { type ReviewState, renderStateBlock } from "~/core/review/state.js";

import { headingOf } from "./heading.js";
import { shortCommit } from "./links.js";
import { summaryMarker } from "./markers.js";
import { renderLane, renderReviewer } from "./summaryLane.js";
import {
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
  const { abilities, blocking, lane, reviewer } = view;
  const isReviewersTurn =
    lane === "slow" && blocking.length === 0 && reviewer?.reason !== "approved";
  const howToAnswer =
    abilities.answersReplies && blocking.length > 0
      ? " Reply to a finding to answer or disagree."
      : "";
  return [
    renderFindings(view, links),
    renderLastFix(view, links),
    renderFixAll(view),
    renderLane(view),
    ...(isReviewersTurn
      ? [renderReviewer(view), renderWhereToLook(view, links)]
      : []),
    `<sub>Reviewed ${shortCommit(links.headSha)}.${howToAnswer}</sub>`,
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
        `<sub>Reviewing ${shortCommit(links.headSha)}.</sub>`,
      ];
    case "not-reviewed":
      return [
        `${view.problem} Read [the run’s log](${view.runUrl}), then run it again from there.`,
        "**Slow:** a person has to approve it until the review runs.",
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
    renderStateBlock(state),
  ]
    .filter((part) => part !== undefined)
    .join("\n\n");
}
