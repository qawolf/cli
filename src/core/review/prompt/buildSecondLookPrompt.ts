import { joinSections } from "./buildReviewPrompt.js";
import { describeLastCheck, describeResult } from "./resultFormat.js";
import {
  describeLanes,
  describeHowToCheckSmallPush,
  describeHowToReview,
} from "./reviewRules.js";
import { describeRuleFiles, describeRulesForSmallPush } from "./ruleFiles.js";
import {
  describeFiles,
  describeReviewFolders,
  describeTrust,
} from "./trust.js";
import { describeLevels } from "./levels.js";
import { describeEarlierFindings, earlierFiles } from "./earlierFindings.js";
import { describeOtherComments } from "./otherComments.js";
import type { ReviewPromptInput, SecondLook } from "./types.js";

export function buildSecondLookPrompt({
  comments,
  earlier,
  files,
  isListCut,
  otherComments,
  profile = "universal",
  rules,
  secondLook: { changesSince, isSmallPush, previousLane },
  subject,
}: ReviewPromptInput & { secondLook: SecondLook }): string {
  const { lastEvidence } = earlier;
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
      ...(lastEvidence === undefined ? [] : [lastEvidence]),
      changesSince,
    ]),
    isSmallPush
      ? describeRulesForSmallPush(rules)
      : describeRuleFiles({ ...rules, comments }),
    ...describeEarlierFindings(earlier),
    ...(otherComments === undefined
      ? []
      : [describeOtherComments(otherComments)]),
    [
      "## What changed since",
      "",
      `Review only the changes in \`${changesSince}\`, and what they do to the rest of the pull request. You already read the rest, so don't start over. First tell the changes apart:`,
      "",
      "- **A fix** answers a finding or a comment that is listed here, yours or someone else's. Do two checks. Can what it described still happen? Did the fix break something that worked before? Report only what the fix broke. A rarer version of the same problem, or a place that could have the same care, is not a new finding. Leave it out of `findings` and of `considered`, also in the last check.",
      "- **New code** does something that no finding or comment asked for. Review it like a first review, for every real bug.",
      "- **Anything else**, such as a move, a new name or a new test, needs one check. Does everything that relied on the old place, name or behavior still work, also outside this pull request's files? If so, leave it.",
      "",
      "When everything is a fix, `findings` is usually `[]`, and that is a good result. The author can't finish when each fix brings new remarks. The one exception is a blocking problem that you come across in the rest while you check these changes. Report it, but don't go looking for more.",
      "",
      "When the base branch was merged in, the patch leaves out what the merge brought. It shows only what the author did differently from an automatic merge. Removed lines with markers such as `<<<<<<<` were a conflict, and the added lines are how the author solved it: check that nothing from either side got lost.",
      "",
      "When the patch ends with a list of files that the base branch changed too, read those files. Check that what this pull request does there still works with what came in. A problem between the two counts as coming from these changes.",
    ],
    isSmallPush
      ? describeHowToCheckSmallPush({ comments, profile })
      : describeHowToReview({ comments, profile }),
    describeLevels({ comments, profile }),
    describeLanes({ isListCut, rules }),
    [
      `Pick the lane for the whole pull request, not only for the new commits.${previousLane === undefined ? "" : ` Last time it was \`${previousLane}\`.`} Change it only when the rules give another answer now: the new commits changed that, the team changed its rules, or it was slow because of a finding.`,
      "",
      ...(lastEvidence === undefined
        ? []
        : [
            `\`${lastEvidence}\` is the \`evidence\` from last time. Hold each rule in it against the code and the lane rules as they are now. Leave out a rule that is gone, and one that matched only because of a finding, open or settled.`,
            "",
          ]),
      "Write `evidence` in full, also when nothing in it changed. Without it, the list from last time stays, and a rule in it that needs a person keeps the pull request slow.",
    ],
    describeResult(files.result),
    describeLastCheck({ profile, resultFile: files.result }),
  ]);
}
