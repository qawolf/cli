import { joinSections } from "./buildReviewPrompt.js";
import { describeLastCheck, describeResult } from "./resultFormat.js";
import {
  describeLanes,
  howToCheckSmallPush,
  howToPickLevel,
  howToReview,
} from "./reviewRules.js";
import { describeRuleFiles, describeRulesForSmallPush } from "./ruleFiles.js";
import {
  describeFiles,
  describeReviewFolders,
  describeTrust,
} from "./trust.js";
import { describeEarlierFindings, earlierFiles } from "./earlierFindings.js";
import { describeOtherComments } from "./otherComments.js";
import type { ReviewPromptInput, SecondLook } from "./types.js";

export function buildSecondLookPrompt({
  earlier,
  files,
  isListCut,
  otherComments,
  rules,
  secondLook: { changesSince, isSmallPush, previousLane },
  subject,
}: ReviewPromptInput & { secondLook: SecondLook }): string {
  return joinSections([
    [
      `# Look again at ${subject}`,
      "",
      `You reviewed this change before. It has new commits. Review what changed since${earlier.open === undefined ? "" : ", and check whether the findings that are still open are settled"}. Nobody can answer questions while you work.`,
    ],
    [
      ...describeFiles(files, describeReviewFolders(files.codeFolder)),
      `- \`${changesSince}\`: what changed since your last review.`,
    ],
    describeTrust(files, [
      ...earlierFiles(earlier),
      ...(otherComments === undefined ? [] : [otherComments]),
      changesSince,
    ]),
    isSmallPush ? describeRulesForSmallPush(rules) : describeRuleFiles(rules),
    ...describeEarlierFindings(earlier),
    ...(otherComments === undefined
      ? []
      : [describeOtherComments(otherComments)]),
    [
      "## What changed since",
      "",
      `Review only the changes in \`${changesSince}\`, and what they do to the rest of the pull request. You already read the rest, so don't start over. A fix can break something else: read it as carefully as any other change.`,
      "",
      "Every new finding has to come from these changes: they cause the problem or make it worse. The rest had its review, and the author can't finish when each push brings new remarks about code that didn't change. The one exception is a blocking problem that you come across there while you check these changes. Report it, but don't go looking for more.",
      "",
      "When the base branch was merged in, the patch leaves out what the merge brought. It shows only what the author did differently from an automatic merge. Removed lines with markers such as `<<<<<<<` were a conflict, and the added lines are how the author solved it: check that nothing from either side got lost.",
      "",
      "When the patch ends with a list of files that the base branch changed too, read those files. Check that what this pull request does there still works with what came in. A problem between the two counts as coming from these changes.",
    ],
    isSmallPush ? howToCheckSmallPush : howToReview,
    howToPickLevel,
    describeLanes({ isListCut, rules }),
    [
      `Pick the lane for the whole pull request, not only for the new commits.${previousLane === undefined ? "" : ` Last time it was \`${previousLane}\`.`} Change it only when the new commits do.`,
    ],
    describeResult(files.result),
    describeLastCheck(files.result),
  ]);
}
