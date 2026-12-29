import type { Comments } from "~/core/review/comments.js";

import type { RuleFiles } from "./types.js";
import { whatGoesWrong } from "./whatGoesWrong.js";

export const howToReadLittle =
  "Put the reads you already know you need in one command. Print the lines you need, not whole files, and at most 300 lines from one command. Don't read the same lines twice.";

const seriousHarm =
  "an action people rely on fails, the software crashes or hangs, data is lost or wrong, a failure looks like success, something private leaks, or someone gets access they shouldn't have";

const howToProve = `Go from what triggers a problem to the bad result, one step at a time, in code you have read. Read more when a step is missing. Then look for what already prevents it: a check earlier in the path, the type, a database rule, the framework, or how sibling code here uses the same API. Drop it when you opened a line that prevents it on this path, or when it belongs under Leave these out or Nitpick below. Realistic valid user inputs, user configs, concurrent requests, halfway failures and documented external callers are real triggers: don't drop a real bug only because no test here passes that input, or because you couldn't open code from outside (go by what you know it does after checking sibling uses here, and say so in \`why\`). For internal code, judge it by its real callers in this repository rather than inventing hypothetical external callers. When a problem needs an unusual or unlikely trigger, keep it only when the harm is serious (${seriousHarm}) or when that case is what this change is for. Put each problem that you drop in \`considered\`, with the line that prevents it or the rule that leaves it out.`;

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
  "- What a linter or a formatter would report.",
  "- Problems that were there before, unless this change makes them worse, more likely or easier to run into.",
  "- Behavior the pull request intentionally changes, unless it unintentionally breaks a user workflow, a documented public contract, or an unrelated caller, or loses data the author did not mean to affect.",
  "- An implausible setup that violates the type, schema or documented contract, unless the result is catastrophic.",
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
  "First read what the change is for. The author's words tell you the goal. They don't prove that the code reaches it.",
  "",
  "Put the reads you already know you need in one step. Don't read the same lines twice.",
  "",
  "Then work in two steps, and don't mix them. While you look for problems, don't decide yet whether they are real. Nobody looks again at a problem that you talked yourself out of while reading.",
  "",
  "### Step 1: list every problem",
  "",
  "Go through the whole change three times, and through every changed file each time. After each time, write a message with every problem you came across, one line each: the file, the line, what goes wrong and when. List the ones you doubt too.",
  "",
  "1. **What is new.** For each changed block, open the file and read the whole function around it. The diff hides what surrounds a change. For each line, ask which input, state, order of events or failure makes it go wrong. Ask that of the unchanged lines in the function too, because the change can make them wrong.",
  "2. **What is gone.** For each line that was removed or replaced, say what it did: a check, a default, an order, a lock, a cleanup, an error that was passed on. Find the code that does that now. When there is none, list it.",
  "3. **What is around it.** Search the repository for every name, field, route and default that changed. Read what calls it and what it calls. Many real problems are in a caller that nobody touched. Then find the other places that do the same job, such as the other platform, the bulk version, or the old way next to the new one. Compare them step by step. When one has a check or a step that the other lacks, list it.",
  "",
  "Each time, hold the code against this:",
  "",
  ...whatGoesWrong,
  "",
  "### Step 2: check each one",
  "",
  `Take the problems on your list one by one. ${howToProve}`,
  "",
  "New code that nothing calls yet counts as used: judge it as its name and the author say it will be. Write each problem once, at the line that causes it. Merge any two findings that share the same root cause or the same fix into one, and name the other affected places in `why`.",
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
  `${howToReadLittle} Open the full diff only when an open finding needs it, or the lane.`,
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
    "Pick it as if every finding were already fixed. A rule that matches only because of a bug you found doesn't count, so never put a bug in `evidence`. A rule about breaking an API matches a change that removes a field, and not one that sometimes fills the field wrongly.",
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
    `Everything else is fast. So is a change to only the words, looks or tests of something in the first five.${rules.skill === undefined ? "" : " The team's Always Slow and Always Fast come before this list. When Always Fast says that everything else is fast, only the last line of this list still counts, and any change to a workflow file."}`,
    ...(isListCut
      ? ["", "GitHub didn't list every file of this change, so it is `slow`."]
      : []),
  ];
}
