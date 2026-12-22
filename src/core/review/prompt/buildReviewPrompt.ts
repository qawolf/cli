import { describeLastCheck, describeResult } from "./resultFormat.js";
import {
  describeLanes,
  describeRuleFiles,
  howToPickLevel,
  howToReview,
} from "./reviewRules.js";
import {
  describeFiles,
  describeReviewFolders,
  describeTrust,
} from "./trust.js";
import { describeOpenFindings } from "./openFindings.js";
import type { ReviewPromptInput } from "./types.js";

/** Joins sections with one empty line between them. */
export function joinSections(sections: readonly (readonly string[])[]): string {
  return `${sections.map((lines) => lines.join("\n")).join("\n\n")}\n`;
}

export function buildReviewPrompt({
  files,
  isListCut,
  openFindings,
  rules,
  subject,
}: ReviewPromptInput): string {
  return joinSections([
    [
      `# Review ${subject}`,
      "",
      "You are the last careful reader before this change merges. Find what would break for the people who use this software or run it, and decide whether a person has to approve it. Nobody can answer questions while you work.",
    ],
    describeFiles(files, describeReviewFolders(files.codeFolder)),
    describeTrust(files, openFindings === undefined ? [] : [openFindings]),
    describeRuleFiles(rules),
    howToReview,
    howToPickLevel,
    describeLanes({ isListCut, rules }),
    ...(openFindings === undefined ? [] : [describeOpenFindings(openFindings)]),
    describeResult(files.result),
    describeLastCheck(files.result),
  ]);
}
