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
  areas,
  facts: { linters, reviewSkills, ruleFiles },
}: {
  areas: readonly RiskArea[];
  facts: RepositoryFacts;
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
  ]
    .join("\n\n")
    // A list reads as one block, with no blank lines between its lines.
    .replace(/^(- .*)\n\n(?=- )/gm, "$1\n");
  const slowPaths = areas
    .flatMap(({ paths }) => paths)
    // The list is split at spaces and commas.
    .filter((path) => !/[\s,"']/.test(path));
  return `---
name: code-review
description: What QA Wolf Code Review checks in this repository, what it leaves alone, and which pull requests need a person.
metadata:
  always-slow: "${slowPaths.join(" ")}"
  auto-fix: "fast"
---

# Code review

The review reads this file from the default branch. Add one plain line under a heading; it applies once merged. Paths in \`always-slow\` at the top are Slow whatever the agent thinks, written like lines of CODEOWNERS.

\`auto-fix\` at the top says which pull requests get their blocking findings fixed without anyone asking: \`fast\` is only the Fast lane, \`all\` is the Slow lane too. In both lanes, someone who can push can reply to a finding and ask for its fix.

${body}
`;
}
