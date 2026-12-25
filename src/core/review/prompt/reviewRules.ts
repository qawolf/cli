import type { Comments } from "~/core/review/comments.js";

import type { RuleFiles } from "./types.js";

export const howToReadLittle =
  "Put the reads you already know you need in one command. Print the lines you need, not whole files, and at most 300 lines from one command. Don't read the same lines twice.";

const howToProve =
  "Keep a finding when you can go from what triggers it to the bad result, one step at a time, in code you have read. If you would write “might” or “could potentially”, read more until you can say when it happens. Then try to prove the finding wrong: look for the check earlier in the path, the type, the database rule or the framework that already prevents it. Drop it only when you can name what prevents it every time. Never drop it because it is rare, or because you found nobody who runs into it. When it depends on something outside this code, such as another service or how someone set it up, keep it and say so in `why`.";

const whatGoesWrong: readonly string[] = [
  "   - **Results:** a condition the wrong way round, a missing case, an empty or missing value, the first and last item, time zones, units, rounding.",
  "   - **Failures:** an error that is swallowed or reported as success, a call nobody waits for, work left half done, a retry that does something twice.",
  "   - **Two at once:** a double click, a job that runs twice, two people editing the same thing, a check that is out of date by the time it's used.",
  "   - **Stored data:** old rows the new code can't read, a delete or update that reaches too far, a migration that runs while the old version is still live.",
  "   - **Access:** a missing permission check, one customer's data shown to another, a secret in a log or a page, input that reaches a query, a command, a path or HTML.",
  "   - **Contracts:** a field, a name, a default or an error that someone outside this change relies on.",
  "   - **Removed code:** what it protected against, and what does that now.",
  "   - **Load:** a query for each row, a list with no limit, a call that never times out.",
];

const styleToLeaveOut: Record<Comments, readonly string[]> = {
  all: [],
  blocking: ["- Style, naming and formatting."],
  bugs: [
    "- Style, naming and formatting, unless a line that the team wrote itself under **Check** asks for it.",
  ],
};

const requests =
  "- Requests for more or better tests, comments or documents, or for work outside this change";

const requestsToLeaveOut: Record<Comments, string> = {
  all: `${requests}, unless a rule file asks for them.`,
  blocking: `${requests}.`,
  bugs: `${requests}, unless a line that the team wrote itself under **Check** asks for it.`,
};

const workNobodyNotices =
  "- A read, loop or copy too many whose cost nobody would notice, database and network calls included. Do report work that grows with the data or the traffic, when it gets large enough here that someone waits, a limit is reached or a bill goes up. Say how large it gets in real use. The most that the code allows doesn't show that anyone gets there.";

const workToLeaveOut: Record<Comments, string> = {
  all: "- A repeated read, loop or copy whose cost nobody would notice. Do report avoidable database or network calls, and work that grows with the data or the traffic. Say what it costs.",
  blocking: workNobodyNotices,
  bugs: workNobodyNotices,
};

const describeWhatToLeaveOut = (comments: Comments): readonly string[] => [
  "Leave these out:",
  "",
  ...styleToLeaveOut[comments],
  "- Anything a linter, a type checker or a test run would report.",
  "- Problems that were there before and that this change doesn't make worse.",
  requestsToLeaveOut[comments],
  "- A part that isn't built yet, unless the author says this change already does it.",
  "- A harmless difference that lasts only while a deploy replaces the old version, such as an old label. Do report broken requests, wrong results, lost data, and anything that stays wrong after the deploy.",
  workToLeaveOut[comments],
  "- Praise, questions, and a summary of the change.",
  "- Lockfiles and generated files, except for a security problem, or when the source they are made from should have changed too and didn't.",
];

export const describeHowToReview = (comments: Comments): readonly string[] => [
  "## How to review",
  "",
  "1. Read what the change is for. The author's words tell you the goal. They don't prove that the code reaches it.",
  "2. Read each changed file whole, not only the changed lines. Then read what calls it and what it calls. Search the repository for every name, field, route and default that changed. Many real problems are in a caller that nobody touched.",
  "3. For each change, look for the input, the order of events or the failure that makes it go wrong:",
  ...whatGoesWrong,
  `4. ${howToProve}`,
  "   New code that nothing calls yet counts as used: judge it as its name and the author say it will be.",
  "5. Write each problem once, at the line that causes it. If one mistake is in several places, name the others in `why`.",
  "",
  ...describeWhatToLeaveOut(comments),
];

export const describeHowToCheckSmallPush = (
  comments: Comments,
): readonly string[] => [
  "## How to look",
  "",
  "1. Read the patch and the open findings, in one command.",
  "2. Read each function that the patch changes whole, with what calls it and what it calls. Search the repository for every name, field, route and default that changed. Many real problems are in a caller that nobody touched.",
  "3. For new code, go through this list, and look for the input, the order of events or the failure that makes it go wrong. For a fix, do only its two checks above:",
  ...whatGoesWrong,
  `4. ${howToProve}`,
  "5. Stop when you held all new code in the patch against that list, checked every fix, and every open finding has its answer.",
  "",
  `${howToReadLittle} Open the full diff only when an open finding needs it.`,
  "",
  ...describeWhatToLeaveOut(comments),
];

export function describeLanes({
  isListCut,
  rules,
}: {
  isListCut: boolean;
  rules: RuleFiles;
}): string[] {
  return [
    "## The lane",
    "",
    "The lane says who approves. `fast`: no person has to. `slow`: someone who owns the code does. It is about what the change touches, not about how good it is, so a finding alone never makes a change slow.",
    "",
    "Slow, when the change affects how one of these behaves:",
    "",
    "- Money: prices, payments, billing, credits.",
    "- Sign-in and access: accounts, sessions, permissions, secrets.",
    "- Changing or deleting stored data: migrations, bulk updates, deletes, how long things are kept.",
    "- Public APIs, and anything else customers' code depends on.",
    "- CI and deploys.",
    "- The rules this review follows: any change at all to the review skill, `AGENTS.md`, `CLAUDE.md` or `CODEOWNERS`.",
    "",
    `Everything else is fast. So is a change to only the words, looks or tests of something in the first five.${rules.skill === undefined ? "" : " The team's Always Slow and Always Fast come before this list."}`,
    ...(isListCut
      ? ["", "GitHub didn't list every file of this change, so it is `slow`."]
      : []),
  ];
}
