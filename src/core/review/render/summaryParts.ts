import { pluralize } from "~/core/pluralize.js";
import { fixAllMarker } from "~/core/review/task.js";

import {
  changedLineUrl,
  commentUrl,
  fileUrl,
  type LinkBase,
  shortCommit,
} from "./links.js";
import { neutraliseLine } from "./neutralise.js";
import type {
  ReviewedView,
  SummaryDecision,
  SummaryFinding,
} from "./summaryView.js";
import { clipWords, startSentence } from "./words.js";

const maxListed = 5;
const maxQuotedWords = 30;

function linkTo(finding: SummaryFinding, links: LinkBase): string {
  const title = neutraliseLine(startSentence(clipWords(finding.title, 12)), {
    links: false,
  });
  const url =
    finding.commentId === undefined
      ? fileUrl(links, { ...finding, ref: links.headSha })
      : commentUrl(links, finding.commentId);
  return `[${title}](${url})`;
}

/** With no comment to open, the summary is the only place that says why. */
function renderItem(finding: SummaryFinding, links: LinkBase): string {
  const answer = finding.needsAnswer ? " **needs your answer**" : "";
  const why =
    finding.commentId === undefined && finding.why !== undefined
      ? `: ${neutraliseLine(clipWords(finding.why, 25))}`
      : "";
  return `- ${linkTo(finding, links)}${why}${answer}`;
}

export function renderFindings(
  { blocking, suggestions }: ReviewedView,
  links: LinkBase,
): string | undefined {
  const more = blocking.length - maxListed;
  const items = [
    ...blocking.slice(0, maxListed).map((one) => renderItem(one, links)),
    ...(more > 0 ? [`- and ${more} more`] : []),
    ...suggestions
      .filter(({ commentId }) => commentId === undefined)
      .map((one) => `${renderItem(one, links)} (suggestion)`),
  ];
  return items.length === 0 ? undefined : items.join("\n");
}

function quote(text: string): string {
  const ownWords = text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith(">"))
    .join(" ");
  return neutraliseLine(clipWords(ownWords, maxQuotedWords));
}

function renderDecision(
  { said, ...finding }: SummaryDecision,
  links: LinkBase,
): string {
  const item = `- ${linkTo(finding, links)}`;
  return said === undefined
    ? item
    : `${item}: ${neutraliseLine(said.by)} [said](${commentUrl(links, said.commentId)}) “${quote(said.text)}”`;
}

export function renderDecisions(
  { blocking, toDecide }: Pick<ReviewedView, "blocking" | "toDecide">,
  links: LinkBase,
): string | undefined {
  if (toDecide.length === 0 || blocking.length > 0) return undefined;
  const items = toDecide.map((one) => renderDecision(one, links));
  return `**Not fixed here.** Approve only if that’s OK:\n\n${items.join("\n")}`;
}

export function renderLastFix(
  { lastFix }: ReviewedView,
  links: LinkBase,
): string | undefined {
  const [first, ...others] = lastFix?.findings ?? [];
  if (lastFix === undefined || first === undefined) return undefined;
  const what =
    others.length === 0
      ? linkTo(first, links)
      : `${others.length + 1} findings`;
  return `I fixed ${what} in ${shortCommit(lastFix.commit)}.`;
}

export function renderFixAll(view: ReviewedView): string | undefined {
  if (view.fixingSuggestions > 0)
    return `I’m fixing ${pluralize(view.fixingSuggestions, "suggestion")} now.`;
  const count = view.suggestions.length;
  if (count === 0 || view.fixing > 0 || !view.abilities.fixesSuggestions)
    return undefined;
  const what = count === 1 ? "the suggestion" : `all ${count} suggestions`;
  return `- [ ] ${fixAllMarker} Fix ${what}`;
}

export function renderWhereToLook(
  { changedPaths, whereToLook }: ReviewedView,
  links: LinkBase,
): string | undefined {
  if (whereToLook.length === 0) return undefined;
  // A bar ends a table cell even inside code.
  const cell = (text: string) => text.replace(/(?<!\\)\|/g, "\\|");
  const rows = whereToLook.map((place) => {
    const name = `${place.file.split("/").at(-1) ?? place.file}:${place.line}`;
    const url = changedPaths.includes(place.file)
      ? changedLineUrl(links, place)
      : fileUrl(links, { ...place, ref: links.headSha });
    const note = neutraliseLine(clipWords(place.note, 25));
    return `| [${cell(neutraliseLine(name, { links: false }))}](${url}) | ${cell(note)} |`;
  });
  return [
    "<details>\n<summary>Where to look</summary>\n",
    `| Where | Why |\n| --- | --- |\n${rows.join("\n")}`,
    "\n</details>",
  ].join("\n");
}
