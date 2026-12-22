import { joinSections } from "./buildReviewPrompt.js";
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
import type { ReviewPromptInput, SecondLook } from "./types.js";

export function buildSecondLookPrompt({
  files,
  isListCut,
  openFindings,
  rules,
  secondLook: { changesSince, previousLane },
  subject,
}: ReviewPromptInput & { secondLook: SecondLook }): string {
  return joinSections([
    [
      `# Look again at ${subject}`,
      "",
      `You reviewed this change before. It has a few new commits. Review what changed since${openFindings === undefined ? "" : ", and check whether the findings that are still open are settled"}. Nobody can answer questions while you work.`,
    ],
    [
      ...describeFiles(files, describeReviewFolders(files.codeFolder)),
      `- \`${changesSince}\`: what changed since your last review.`,
    ],
    describeTrust(files, [
      ...(openFindings === undefined ? [] : [openFindings]),
      changesSince,
    ]),
    describeRuleFiles(rules),
    ...(openFindings === undefined ? [] : [describeOpenFindings(openFindings)]),
    [
      "## What changed since",
      "",
      `Review only the changes in \`${changesSince}\`, and what they do to the rest of the pull request. You already read the rest, so don't start over. A fix can break something else: read it as carefully as any other change.`,
    ],
    howToReview,
    howToPickLevel,
    describeLanes({ isListCut, rules }),
    [
      `Pick the lane for the whole pull request, not only for the new commits.${previousLane === undefined ? "" : ` Last time it was \`${previousLane}\`.`} Change it only when the new commits do.`,
    ],
    describeResult(files.result),
    describeLastCheck(files.result),
  ]);
}
