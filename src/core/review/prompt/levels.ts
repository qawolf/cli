import type { Comments } from "~/core/review/comments.js";

const nitpicks: readonly string[] = [
  "  - It needs two unlikely things together, such as an outage at the moment of an edit, and nothing shows that this happens here.",
  "  - It puts itself right with the next run, refresh or retry, and nobody acted on it before that.",
  "  - It is an input nobody sends, a setup nobody here has, or a number so slightly off that nobody would decide anything else.",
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
    `${whatToReport[comments]} A real bug goes wrong for someone who uses or runs this software, in a situation that happens here. For each finding, write in \`seenHere\` who it happens to, what they are doing, and where you saw that this comes up here: the page, the route, the caller, the job, the setting or the data. When all you have is “if someone …” or “a team that …”, look for that someone in the code, the data and the documents. When you find nothing, it is a nitpick.`,
    "",
    "- `blocking`: a bug that people run into in normal use, and that breaks something they rely on or gives them a wrong result. Or a rarer one that can really happen here and does harm that can't be undone: data is lost for good, money moves wrongly, something private leaks, or someone gets access they shouldn't have.",
    `- ${comments === "blocking" ? "**Smaller:**" : "`suggestion`:"} a real bug with less harm. It happens now and then, or to a few people, or there is an easy way round it.${comments === "blocking" ? " Leave it out." : ""}`,
    `- **Nitpick:** ${comments === "all" ? "a `suggestion`, never `blocking`." : "leave it out."}`,
    ...nitpicks,
    "",
    ...(comments === "bugs" ? [ownRule, ""] : []),
    `When you are not sure that a bug is real, read more code until you know. When it is real and you can't choose the level, it is ${comments === "blocking" ? "the smaller one" : "a `suggestion`"}. Never drop a real bug to keep the list short, and never add a finding to look thorough.`,
  ];
}
