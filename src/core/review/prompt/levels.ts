import type { Comments } from "~/core/review/comments.js";

const nitpicks: readonly string[] = [
  "  - It is only about how the code reads, such as style, naming or structure, and the software does the same thing either way.",
  "  - It breaks a rule about how code, tests or documents are written, and nothing goes wrong for anyone.",
];

const ownRule =
  "A line that the team wrote itself under **Check** in its review skill counts, also when it is about style: a change that breaks it gets a `suggestion`. A line there that only points to another file doesn't make every rule in that file count.";

const whatToReport: Record<Comments, string> = {
  all: "Report every real bug, big or small. This team wants to hear about nitpicks too.",
  blocking:
    "This team wants to hear only about blocking problems. Leave out everything else, also when it is true.",
  bugs: "Report every real bug, big or small. Leave out every nitpick, also when it is true.",
};

export function describeLevels(comments: Comments): string[] {
  return [
    "## Bug or nitpick",
    "",
    `${whatToReport[comments]} A bug changes what the software does: the code lets it happen, and the result is wrong for someone who uses or runs it. How unlikely it is never makes it a nitpick. For each finding, write in \`seenHere\` who it happens to, what has to happen first, and where you saw that: the page, the route, the caller, the job, the setting or the data. When you didn't see it come up here, say that in \`seenHere\` and keep the finding.`,
    "",
    "- `blocking`: a bug that people run into in normal use, and that breaks something they rely on or gives them a wrong result. Or a catastrophic one, however rare: the whole service goes down, data is lost for good, money moves wrongly, something private leaks, or someone gets access they shouldn't have.",
    `- ${comments === "blocking" ? "**Smaller:**" : "`suggestion`:"} a real bug with less harm. It happens now and then, or to a few people, or needs something unusual first, or there is an easy way round it.${comments === "blocking" ? " Leave it out." : ""}`,
    "- **Rare:** when a bug needs something unusual first, say in `why` what that is and that the chance is low. A catastrophic bug is still `blocking`.",
    `- **Nitpick:** ${comments === "all" ? "a `suggestion`, never `blocking`." : "leave it out."}`,
    ...nitpicks,
    "",
    ...(comments === "bugs" ? [ownRule, ""] : []),
    `When you are not sure that a bug is real, read more code until you know. When it is real and you can't choose the level, it is ${comments === "blocking" ? "the smaller one" : "a `suggestion`"}. Never drop a ${comments === "blocking" ? "blocking" : "real"} bug because it is rare or to keep the list short, and never add a finding to look thorough.`,
  ];
}
