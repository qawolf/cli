import { learnedHeading } from "~/core/review/names.js";

import { toOneLine } from "./plainText.js";
import { wordsOf } from "./lessons.js";

/** The skill file with one more bullet, or undefined when it already has that rule. */
export function addRule(skill: string, check: string): string | undefined {
  const rule = toOneLine(check);
  const lines = skill.split("\n");
  if (lines.some((line) => wordsOf(line) === wordsOf(rule))) return undefined;

  const lineEnd = skill.includes("\r\n") ? "\r\n" : "\n";
  const heading = lines.findIndex((line) => line.trimEnd() === learnedHeading);
  if (heading === -1) {
    const start =
      skill === "" || skill.endsWith("\n") ? skill : skill + lineEnd;
    return `${start}${lineEnd}${learnedHeading}${lineEnd}${lineEnd}- ${rule}${lineEnd}`;
  }
  const next = lines.findIndex(
    (line, index) => index > heading && /^#{1,2} /.test(line),
  );
  let last = (next === -1 ? lines.length : next) - 1;
  while (lines[last]?.trim() === "") last -= 1;

  const isInList = /^(?:[-*+] |\s+\S)/.test(lines[last] ?? "");
  const before = lines
    .slice(0, last + 1)
    .join("\n")
    .replace(/\r$/, "");
  const after = lines.slice(last + 1).join("\n");
  return `${before}${lineEnd}${isInList ? "" : lineEnd}- ${rule}${lineEnd}${after}`;
}
