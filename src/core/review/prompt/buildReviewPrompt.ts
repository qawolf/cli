import { describeLastCheck, describeResult } from "./resultFormat.js";
import { describeHowToReview, describeLanes } from "./reviewRules.js";
import { describeRuleFiles } from "./ruleFiles.js";
import {
  describeFiles,
  describeReviewFolders,
  describeTrust,
} from "./trust.js";
import { describeLevels } from "./levels.js";
import { describeEarlierFindings, earlierFiles } from "./earlierFindings.js";
import { describeOtherComments } from "./otherComments.js";
import type { ReviewPromptInput } from "./types.js";

/** Joins sections with one empty line between them. */
export function joinSections(sections: readonly (readonly string[])[]): string {
  return `${sections.map((lines) => lines.join("\n")).join("\n\n")}\n`;
}

export function buildReviewPrompt({
  comments,
  earlier,
  files,
  isListCut,
  otherComments,
  profile = "universal",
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
    describeTrust(files, [
      ...earlierFiles(earlier),
      ...(otherComments === undefined ? [] : [otherComments]),
    ]),
    describeRuleFiles({ ...rules, comments }),
    describeHowToReview({ comments, profile }),
    describeLevels({ comments, profile }),
    describeLanes({ isListCut, rules }),
    ...describeEarlierFindings(earlier),
    ...(otherComments === undefined
      ? []
      : [describeOtherComments(otherComments)]),
    describeResult(files.result),
    describeLastCheck({ profile, resultFile: files.result }),
  ]);
}
