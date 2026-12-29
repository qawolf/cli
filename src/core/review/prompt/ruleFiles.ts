import type { Comments } from "~/core/review/comments.js";

import type { RuleFiles } from "./types.js";

export function describeRuleFiles({
  comments = "bugs",
  nearby,
  skill,
}: RuleFiles & { comments?: Comments }): string[] {
  if (skill === undefined && nearby.length === 0)
    return [
      "## The team's rules",
      "",
      "This repository has no written rules, so use the checks below. Leave `rule` out of every finding.",
    ];
  const ruleScope =
    comments === "all"
      ? ""
      : " Don't invent findings just because a rule file exists: flag a rule from `AGENTS.md`, `CLAUDE.md` or a linked document only when breaking it causes a real bug, or when the team wrote it itself under **Check** in its review skill.";
  return [
    "## The team's rules",
    "",
    "Read these first, from the current folder:",
    "",
    ...(skill === undefined
      ? []
      : [
          `- \`${skill}\`: the team's review rules. **Check** and **Don't flag** win over the checks below. **Always Slow** and **Always Fast** win over the lane rules below. **Notify** lists people to tell, not owners, and the summary tells them.`,
        ]),
    ...nearby.map(
      (path) =>
        `- \`${path}\`: applies to its own folder and everything in it.`,
    ),
    "",
    `When one of them points to a skill or a document about the code that changed, read that too, from the current folder.${ruleScope} A finding that breaks one of these rules quotes it in \`rule\`.`,
  ];
}

export function describeRulesForSmallPush({
  nearby,
  skill,
}: RuleFiles): string[] {
  if (skill === undefined && nearby.length === 0)
    return describeRuleFiles({ nearby });
  return [
    "## The team's rules",
    "",
    "Your last review held the whole pull request against every rule. Don't do that again. Skip the passes, the checklists and the documents that these files point to, even where they tell you to go through them:",
    "",
    ...(skill === undefined
      ? []
      : [
          `- \`${skill}\`: read this one file. **Don't flag**, **Always Slow**, **Always Fast** and what it says about owners still count. So does a **Check** rule that the new commits break.`,
        ]),
    ...nearby.map(
      (path) =>
        `- \`${path}\`: read it only when the new commits change a file in its folder, or when a reply that you answer is about a file there.`,
    ),
    "",
    "A finding that breaks one of these rules quotes it in `rule`.",
  ];
}

export function describeRulesForAnswer({ nearby, skill }: RuleFiles): string[] {
  if (skill === undefined && nearby.length === 0)
    return describeRuleFiles({ nearby });
  return [
    "## The team's rules",
    "",
    "These files are for a review of the whole change. Skip their passes, their checklists and the documents they point to, unless a finding or a reply quotes one:",
    "",
    ...(skill === undefined
      ? []
      : [
          `- \`${skill}\`: read this one file. **Don't flag** says what this team does on purpose.`,
        ]),
    ...nearby.map(
      (path) =>
        `- \`${path}\`: read it only when a finding is about a file in its folder, or when a fix changes one there.`,
    ),
  ];
}
