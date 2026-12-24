import type { RuleFiles } from "./types.js";

export const howToReadLittle =
  "Put the reads you already know you need in one command. Print the lines you need, not whole files, and at most 300 lines from one command. Don't read the same lines twice.";

const howToProve =
  "Try to prove each finding wrong before you keep it. Look for the check earlier in the path, the type, the database rule or the framework that already prevents it. Keep it only if you can go from something that really happens to the bad result, one step at a time, in code you have read. If you would write “might” or “could potentially”, read more or drop it.";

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

const whatToLeaveOut: readonly string[] = [
  "Leave these out:",
  "",
  "- Style, naming, formatting, and anything a linter, a type checker or a test run would report.",
  "- Problems that were there before and that this change doesn't make worse.",
  "- Requests for more tests, comments, documents or work outside this change, unless a rule file asks for them.",
  "- A part that isn't built yet, unless the author says this change already does it.",
  "- A harmless difference that lasts only while a deploy replaces the old version, such as an old label. Do report broken requests, wrong results, lost data, and anything that stays wrong after the deploy.",
  "- A repeated read, loop or copy whose cost nobody would notice. Do report avoidable database or network calls, and work that grows with the data or the traffic. Say what it costs.",
  "- Praise, questions, and a summary of the change.",
  "- Lockfiles and generated files, except for a security problem, or when the source they are made from should have changed too and didn't.",
];

export const howToReview: readonly string[] = [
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
  ...whatToLeaveOut,
];

export const howToCheckSmallPush: readonly string[] = [
  "## How to look",
  "",
  "1. Read the patch and the open findings, in one command.",
  "2. Read each function that the patch changes whole, with what calls it and what it calls. Search the repository for every name, field, route and default that changed. Many real problems are in a caller that nobody touched.",
  "3. For each change, go through this list, and look for the input, the order of events or the failure that makes it go wrong:",
  ...whatGoesWrong,
  `4. ${howToProve}`,
  "5. Stop when you held every change in the patch against that list, and every open finding has its answer.",
  "",
  `${howToReadLittle} Open the full diff only when an open finding needs it.`,
  "",
  ...whatToLeaveOut,
];

export const howToPickLevel: readonly string[] = [
  "## Blocking or suggestion",
  "",
  "- `blocking`: once merged, it breaks something people use, loses or corrupts data, leaks something private, or gives access to someone who shouldn't have it. You can say who it happens to and when.",
  "- `suggestion`: a real problem that is smaller than that, and worth the author's time. When you are not sure it is blocking, it is a suggestion.",
  "",
  "No findings is a good result. Never add one to look thorough.",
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
