import type { Comments } from "~/core/review/comments.js";

const nitpicks: readonly string[] = [
  "  - It is only about how the code reads, such as style, naming or structure, and the software does the same thing either way.",
  "  - It breaks a rule about how code, tests or documents are written, and nothing goes wrong for anyone.",
  "  - The software still does its job: a logging, metric, or message wording difference when the operation and error handling still work, a short wait, an extra safe retry, a safe refusal, or a fallback that works.",
  "  - The code, its documents or the author says it is meant to work this way, and nothing is lost.",
];

const ownRule =
  "A line that the team wrote itself under **Check** in its review skill counts, also when it is about style: a change that breaks it gets a `suggestion`. A line there that only points to another file doesn't make every rule in that file count.";

const whatToReport: Record<Comments, string> = {
  all: "Report real bugs that cause a wrong or lost result, a failed action, a crash, a hang, data loss, a broken contract, or an access leak. This team wants to hear about nitpicks too.",
  blocking:
    "This team wants to hear only about blocking problems. Leave out everything else, also when it is true.",
  bugs: "Report real bugs that cause a wrong or lost result, a failed action, a crash, a hang, data loss, a broken contract, or an access leak. Leave out every nitpick and low-impact hypothetical, also when it is true.",
};

export function describeLevels(comments: Comments): string[] {
  return [
    "## Bug or nitpick",
    "",
    `${whatToReport[comments]} Realistic valid user inputs, user configs, concurrent requests, halfway failures, and documented public APIs are real triggers, even when no test in this repository exercises them. For internal functions or endpoints whose callers live in this repository, judge them by those real callers. For each finding, write in \`seenHere\` who it happens to and what has to happen first (the page, route, caller, config, or input).`,
    "",
    "- `blocking`: a bug that people run into in normal use, and that breaks something they rely on or gives them a wrong result. Or a catastrophic one, however rare: the whole service goes down, data is lost for good, money moves wrongly, something private leaks, or someone gets access they shouldn't have.",
    `- ${comments === "blocking" ? "**Smaller:**" : "`suggestion`:"} a real bug with noticeable harm that affects fewer users, needs a less common valid input, or has an easy workaround.${comments === "blocking" ? " Leave it out." : ""}`,
    "- **Rare:** when a bug needs an unusual or unlikely precondition, report it only when the harm is serious or when that case is what this change is for. Say in `why` what it needs and that the chance is low. A catastrophic bug is still `blocking`.",
    `- **Nitpick:** ${comments === "all" ? "a `suggestion`, never `blocking`." : "leave it out."}`,
    ...nitpicks,
    "",
    ...(comments === "bugs" ? [ownRule, ""] : []),
    `When you are not sure that a bug is real, read more code until you know. Check how sibling code in this repository uses the same external API before claiming it fails; otherwise don't drop a real bug only because you couldn't open outside code, and say what you couldn't open in \`why\`. When a bug is real and you can't choose the level, it is ${comments === "blocking" ? "the smaller one" : "a `suggestion`"}. Never add a finding to look thorough.`,
  ];
}
