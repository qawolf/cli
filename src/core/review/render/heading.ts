import { pluralize } from "~/core/pluralize.js";

import type { ReviewedView, SummaryView } from "./summaryView.js";

export type Heading = { icon: "✅" | "❌" | "⏳" | "⚠️" | "👀"; text: string };

const reviewing: Heading = { icon: "⏳", text: "Reviewing" };
const passed: Record<ReviewedView["approval"], string> = {
  fine: "Passed, no reviewer needed",
  off: "Passed",
  refused: "Passed, a person has to approve",
};

function headingOfReviewed(view: ReviewedView): Heading {
  const { blocking, fixing, lane, reviewer } = view;
  const findings = pluralize(blocking.length, "blocking finding");
  if (blocking.length > 0 && fixing > 0)
    return {
      icon: "⏳",
      text:
        fixing < blocking.length
          ? `Fixing ${fixing} of ${findings}`
          : `Fixing ${findings}`,
    };
  if (blocking.length > 0) return { icon: "❌", text: findings };
  if (view.isRestUnseen) return reviewing;
  if (lane === "fast") return { icon: "✅", text: passed[view.approval] };
  if (reviewer?.reason === "approved")
    return { icon: "✅", text: `Passed, approved by @${reviewer.handle}` };
  if (view.suggestionsBeforeReviewer > 0)
    return {
      icon: "👀",
      text: `Waiting on ${pluralize(view.suggestionsBeforeReviewer, "suggestion")}`,
    };
  return {
    icon: "👀",
    text: `Waiting on ${reviewer ? `@${reviewer.handle}` : "a reviewer"}`,
  };
}

/** What is left to do. The summary and the check both open with it. */
export function headingOf(view: SummaryView): Heading {
  if (view.type === "reviewing") return reviewing;
  if (view.type === "not-reviewed") return { icon: "⚠️", text: "Not reviewed" };
  return headingOfReviewed(view);
}
