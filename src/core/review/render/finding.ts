import { reviewSkillPath } from "~/core/review/names.js";
import type { Finding } from "~/core/review/result.js";

import { fileUrl, type LinkBase } from "./links.js";
import { findingMarkerOf } from "./markers.js";
import { neutraliseLine, neutraliseLines } from "./neutralise.js";
import {
  clipWords,
  continueSentence,
  countWords,
  endSentence,
} from "./words.js";

/** What the review can do about a finding today. A comment never promises more. */
export type ReviewAbilities = {
  answersReplies: boolean;
  fixesBlocking: boolean;
  fixesSuggestions: boolean;
  suggestsEdits?: boolean;
};

const wordLimits = { blocking: 80, suggestion: 45 } as const;
const partLimits = { fix: 20, rule: 20, title: 12 } as const;
const fewestWhyWords = 12;

/** GitHub's own suggestion replaces exactly the lines the comment is on. */
function renderSuggestionBlock(finding: Finding): string | undefined {
  if (finding.fix?.kind !== "edits") return undefined;
  const [edit, ...others] = finding.fix.edits;
  if (edit === undefined || others.length > 0) return undefined;
  const covers =
    edit.file === finding.file &&
    edit.startLine === (finding.startLine ?? finding.line) &&
    edit.endLine === finding.line;
  if (!covers) return undefined;
  const runs = edit.replacement.match(/`+/g) ?? [];
  const fence = "`".repeat(
    Math.max(2, ...runs.map(({ length }) => length)) + 1,
  );
  const code =
    edit.replacement === "" ? "" : `${edit.replacement.replace(/\n$/, "")}\n`;
  return `${fence}suggestion\n${code}${fence}`;
}

export function renderFix(
  finding: Finding,
  abilities: ReviewAbilities,
): { text: string; words: number } | undefined {
  const { fix, level } = finding;
  if (fix === undefined) return undefined;
  const say = (text: string) => ({ text, words: countWords(text) });
  if (fix.kind === "question") {
    const question = neutraliseLine(clipWords(fix.question, partLimits.fix));
    return say(
      abilities.answersReplies
        ? `${question} Reply and I’ll fix it.`
        : question,
    );
  }
  const summary = endSentence(
    neutraliseLine(continueSentence(clipWords(fix.summary, partLimits.fix))),
  );
  if (level === "blocking" && abilities.fixesBlocking)
    return say(`I’m fixing this now: ${summary}`);
  const block =
    abilities.suggestsEdits === false
      ? undefined
      : renderSuggestionBlock(finding);
  return block === undefined
    ? say(`To fix it: ${summary}`)
    : { text: block, words: 0 };
}

function renderRule(finding: Finding, links: LinkBase): string | undefined {
  const { rule } = finding;
  if (rule === undefined) return undefined;
  const name =
    rule.file === reviewSkillPath
      ? "your review skill"
      : neutraliseLine(rule.file, { links: false });
  const url = fileUrl(links, { file: rule.file, line: rule.line, ref: "HEAD" });
  const text = neutraliseLine(clipWords(rule.text, partLimits.rule));
  return `<sub>From [${name}](${url}): “${text}”</sub>`;
}

function renderSteps({ level, steps }: Finding): string | undefined {
  if (level !== "blocking" || !steps) return undefined;
  return `<details>\n<summary>Step by step</summary>\n\n${neutraliseLines(steps)}\n\n</details>`;
}

export function renderHeadline({ level, title }: Finding, id: string): string {
  const label = level === "blocking" ? "Blocking" : "Suggestion";
  const words = continueSentence(clipWords(title, partLimits.title));
  return `${findingMarkerOf(id)}\n**${label}: ${neutraliseLine(words, { links: false })}**`;
}

/** One inline comment, with its id hidden at the start. */
export function renderFinding({
  abilities,
  finding,
  id,
  links,
}: {
  abilities: ReviewAbilities;
  finding: Finding;
  id: string;
  links: LinkBase;
}): string {
  const title = continueSentence(clipWords(finding.title, partLimits.title));
  const fix = renderFix(finding, abilities);
  const ruleWords = Math.min(
    countWords(finding.rule?.text ?? ""),
    partLimits.rule,
  );
  const left =
    wordLimits[finding.level] -
    countWords(title) -
    (fix?.words ?? 0) -
    ruleWords -
    (finding.rule ? 5 : 1);
  return [
    renderHeadline(finding, id),
    neutraliseLine(clipWords(finding.why, Math.max(left, fewestWhyWords))),
    renderSteps(finding),
    fix?.text,
    renderRule(finding, links),
  ]
    .filter((part) => part !== undefined)
    .join("\n\n");
}
