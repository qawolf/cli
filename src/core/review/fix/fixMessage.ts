import {
  cutToFit,
  toOneLine,
  withoutPings,
} from "~/core/review/learn/plainText.js";

const maxHeadline = 72;

/** `[skip ci]` in a commit would turn off the checks on the fix. */
const toCommitText = (title: string) =>
  withoutPings(toOneLine(title)).replace(/\[/g, "(").replace(/\]/g, ")");

/** What was done, then what it was for. */
export function fixMessage(
  fixes: readonly { summary: string; title: string }[],
): { body: string; headline: string } {
  const [first, ...others] = fixes;
  if (first !== undefined && others.length === 0)
    return {
      body: toCommitText(first.title),
      headline: cutToFit(toCommitText(first.summary), maxHeadline),
    };
  return {
    body: fixes
      .map(
        ({ summary, title }) =>
          `- ${toCommitText(title)}: ${toCommitText(summary)}`,
      )
      .join("\n"),
    headline: `Fix ${fixes.length} review findings`,
  };
}
