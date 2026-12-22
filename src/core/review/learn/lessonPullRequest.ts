import { lessonBranchPrefix } from "~/core/review/names.js";
import type { LessonState } from "~/core/review/state.js";

import type { Lesson } from "./lessons.js";
import { cutToFit, toSafeMarkdown, withoutPings } from "./plainText.js";

const maxCheckInTitle = 70;
const maxListed = 10;

const whatHappened: Record<LessonState["source"], string> = {
  "defect-fixed-here": "fixed a defect that an earlier pull request caused",
  "dismissed-finding": "a person turned down a finding",
  "missed-by-review": "a person caught something the review missed",
};

export function lessonBranchOf({ id }: Pick<Lesson, "id">): string {
  return `${lessonBranchPrefix}${id}`;
}

export function lessonTitle({ check }: Lesson): string {
  return withoutPings(
    `Teach the code review: ${cutToFit(check, maxCheckInTitle)}`,
  );
}

export function lessonBody({ check, taughtBy }: Lesson): string {
  const rows = taughtBy
    .slice(0, maxListed)
    .map(
      ({ evidence, pullRequest, source }) =>
        `- #${String(pullRequest)}, ${whatHappened[source]}: ${toSafeMarkdown(evidence)}`,
    );
  const more = taughtBy.length - rows.length;
  return [
    "This adds one rule to the code review skill:",
    "",
    `> ${toSafeMarkdown(check)}`,
    "",
    `${String(taughtBy.length)} pull requests taught it:`,
    "",
    ...rows,
    ...(more > 0 ? [`- And ${String(more)} more.`] : []),
    "",
    "Merge this and the review follows the rule. You can edit the wording first. Close it and this rule is never suggested again.",
  ].join("\n");
}
