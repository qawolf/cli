import { pluralize } from "~/core/pluralize.js";

import { fileUrl, type LinkBase } from "./links.js";
import { neutraliseLine } from "./neutralise.js";
import { ruleFileName } from "./ruleFileName.js";
import type { ReviewedView, SummaryEvidence } from "./summaryView.js";
import { clipWords, endSentence, startSentence } from "./words.js";

const maxRuleWords = 12;
const maxWhyWords = 30;

function headingOfEvidence({
  evidence,
  lane,
}: Pick<ReviewedView, "evidence" | "lane">): string {
  const needed = evidence.filter(({ needsPerson }) => needsPerson).length;
  const rules = pluralize(evidence.length, "rule");
  if (needed > 0)
    return `Evidence: ${needed} of ${rules} checked ${needed === 1 ? "asks" : "ask"} for a person`;
  return lane === "fast"
    ? `Evidence: ${rules} checked, none asks for a person`
    : `Evidence: ${rules} checked`;
}

function renderOne(
  { file, line, needsPerson, rule, why }: SummaryEvidence,
  links: LinkBase,
): string {
  const icon = needsPerson ? "👀" : "✅";
  const name = neutraliseLine(startSentence(clipWords(rule, maxRuleWords)), {
    links: false,
  });
  const reason = endSentence(neutraliseLine(clipWords(why, maxWhyWords)));
  if (file === undefined) return `- ${icon} **${name}:** ${reason}`;
  const url = fileUrl(links, { file, line, ref: "HEAD" });
  return `- ${icon} **${name}** ([${ruleFileName(file)}](${url})): ${reason}`;
}

export function renderEvidence(
  { evidence, lane }: ReviewedView,
  links: LinkBase,
): string | undefined {
  if (evidence.length === 0) return undefined;
  const items = [
    ...evidence.filter(({ needsPerson }) => needsPerson),
    ...evidence.filter(({ needsPerson }) => !needsPerson),
  ].map((one) => renderOne(one, links));
  return `<details>\n<summary>${headingOfEvidence({ evidence, lane })}</summary>\n\n${items.join("\n")}\n\n</details>`;
}

export function renderBugs({
  bugs,
  comments,
  filesToReview = 0,
  isRestUnseen,
}: ReviewedView): string | undefined {
  if (bugs === "left" || isRestUnseen) return undefined;
  const what = comments === "blocking" ? "blocking bugs" : "bugs";
  if (bugs === "none-left") return `No ${what} left to fix.`;
  const where =
    filesToReview === 0
      ? ""
      : ` in ${pluralize(filesToReview, "changed file")}`;
  return `No ${what} found${where}.`;
}
