import { plainText } from "./plainText.js";

export type Remark = { file: string; line?: number | undefined; text: string };

const nearbyLines = 3;
const likeness = { onNearbyLine: 0.45, onSameLine: 0.3 } as const;
const fewestSharedWords = 4;
const comparedWords = 80;
const commonWords = new Set(
  "the and for are was with that this when then can not from its but into after before while one every each blocking suggestion has have does out only same still will than which who their they them there new fix".split(
    " ",
  ),
);

function wordsOf(text: string): Set<string> {
  const words = plainText(text)
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .match(/[a-z][a-z\d]{2,}/g);
  return new Set(
    (words ?? [])
      .filter((word) => !commonWords.has(word))
      .slice(0, comparedWords)
      .map((word) => word.replace(/(?:ing|ed|es|s)$/, "")),
  );
}

export function isSameProblem(ours: Remark, theirs: Remark): boolean {
  if (ours.line === undefined || theirs.line === undefined) return false;
  const linesApart = Math.abs(ours.line - theirs.line);
  if (ours.file !== theirs.file || linesApart > nearbyLines) return false;
  const ourWords = wordsOf(ours.text);
  const theirWords = wordsOf(theirs.text);
  const shared = [...ourWords].filter((word) => theirWords.has(word)).length;
  const alike = shared / Math.min(ourWords.size, theirWords.size);
  return (
    shared >= fewestSharedWords &&
    alike >= (linesApart === 0 ? likeness.onSameLine : likeness.onNearbyLine)
  );
}
