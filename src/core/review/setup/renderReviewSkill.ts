import type { ReviewAgent } from "./agents.js";
import type { RiskArea } from "./findRiskAreas.js";
import type { RepositoryFacts } from "./readRepositoryFacts.js";

const code = (text: string) => `\`${text}\``;

const listed = (items: readonly string[]) =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1) ?? ""}`;

function section(heading: string, lines: readonly string[]): string {
  return [`## ${heading}`, ...lines.map((line) => `- ${line}`)].join("\n\n");
}

/** The starting `.agents/skills/code-review/SKILL.md`. It holds only what is true for this repository. */
export function renderReviewSkill({
  agent,
  areas,
  facts: { linters, reviewSkills, ruleFiles },
  model,
  reasoning = "default",
  skip,
}: {
  agent: ReviewAgent;
  areas: readonly RiskArea[];
  facts: RepositoryFacts;
  model: string;
  reasoning?: string | undefined;
  skip: readonly string[];
}): string {
  const check = [
    ...(ruleFiles.length > 0
      ? [`The rules in ${listed(ruleFiles.map(code))}.`]
      : []),
    ...reviewSkills.map((path) => `What ${code(path)} says to check.`),
  ];
  const dontFlag =
    linters.length > 0
      ? [
          `Style that ${listed(linters)} already ${linters.length > 1 ? "cover" : "covers"}.`,
        ]
      : [];
  const alwaysSlow = areas.map(
    ({ paths, what }) => `${paths.map(code).join(", ")}: ${what}.`,
  );
  const body = [
    section("Check", check),
    section("Don't flag", dontFlag),
    section("Always Slow", alwaysSlow),
    section("Always Fast", []),
    section("Notify", []),
  ]
    .join("\n\n")
    // A list reads as one block, with no blank lines between its lines.
    .replace(/^(- .*)\n\n(?=- )/gm, "$1\n");
  const slowPaths = areas
    .flatMap(({ paths }) => paths)
    // The list is split at spaces and commas.
    .filter((path) => !/[\s,"']/.test(path));
  const isChosenHere = agent !== "custom";
  const settings = isChosenHere
    ? `  agent: "${agent}"\n  model: "${model}"\n  reasoning: "${reasoning}"\n`
    : "";
  const aboutSettings = isChosenHere
    ? `\`agent\`, \`model\` and \`reasoning\` at the top say who reviews. \`agent\` is \`codex\`, \`claude\` or \`cursor\`, and each reads its own secret: \`OPENAI_API_KEY\`, \`ANTHROPIC_API_KEY\` or \`CURSOR_API_KEY\`. \`reasoning\` is a level the agent knows, such as \`high\`. \`default\` leaves the choice to the agent, and Cursor takes only that.\n\n`
    : "";
  return `---
name: code-review
description: What QA Wolf Code Review checks in this repository, what it leaves alone, and which pull requests need a person.
metadata:
${settings}  always-slow: "${slowPaths.join(" ")}"
  auto-fix: "fast"
  auto-merge: "fast"
  comments: "bugs"
  skip: "${skip.join(" ")}"
---

# Code review

The review reads this file from the default branch. Add one plain line under a heading; it applies once merged. Paths in \`always-slow\` at the top are Slow whatever the agent thinks, written like lines of CODEOWNERS.

\`auto-fix\` at the top says which pull requests get their blocking findings fixed without anyone asking: \`fast\` is only the Fast lane, \`all\` is the Slow lane too, and \`off\` is none. Whatever it says, someone who can push can reply to a finding and ask for its fix.

\`auto-merge\` at the top says which pull requests merge by themselves once every required check and approval is in: \`fast\` is only the Fast lane, \`all\` is the Slow lane too, after a person approves, and \`off\` is none. Whoever opened a pull request can always turn on GitHub's own auto-merge.

\`comments\` at the top says what is worth a comment: \`bugs\` is every real bug, big or small, common or rare, \`blocking\` is only what has to be fixed before the merge, and \`all\` adds nitpicks, such as style and naming. A nitpick never blocks a merge.

**Notify** names who wants to hear about a change without having to approve it. Write the path in backticks, then the names, such as \`/db/\`: @acme/data. The review mentions them in its summary.

\`skip\` at the top names the pull requests that get no review, by who opens them: \`renovate[bot]\`, or \`release-bot:release/*\` for only those branches. Name only bots, because nobody reviews what is on this list.

${aboutSettings}${body}
`;
}
