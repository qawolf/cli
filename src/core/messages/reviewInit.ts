import { reviewWorkflowPath } from "~/core/review/names.js";

const withReason = (text: string, reason: string) =>
  reason ? `${text}\n${reason}` : text;

/** What `qawolf review init` prints. */
export const reviewInitMessages = {
  badAgent: (name: string, known: readonly string[]) =>
    `"${name}" isn't an agent the review knows. Use one of: ${known.join(", ")}.`,
  badModel: (name: string) =>
    `"${name}" doesn't look like a model name. Use letters, numbers, dots, dashes, colons and slashes.`,
  askAutoMerge: (repository: string) =>
    `Turn on "Allow auto-merge" in ${repository}? Then Fast lane pull requests can merge by themselves.`,
  askEnvironment: (name: string, branch: string) =>
    `Make the environment ${name}, for ${branch} only? No other branch can then read the key in it.`,
  askRequiredCheck: (branch: string) =>
    `Make the review required on ${branch}? Then nothing merges before its review is done. Administrators can still merge without it. Pull requests that are open now need a new commit first.`,
  askSecret: (name: string) =>
    `Add the ${name} secret now? GitHub's own command asks for the key, so this one never sees it.`,
  badEnvironment: (name: string) =>
    `"${name}" doesn't look like an environment's name. Use letters, numbers, dots, dashes and underscores.`,
  badReasoning: (level: string) =>
    `"${level}" doesn't look like a reasoning level. Use one word, such as high, or default.`,
  badSetting: ({ problem, value }: { problem: string; value: string }) =>
    problem === "cursorReasoning"
      ? `Cursor has no reasoning level of its own, so "${value}" can't be used. Choose a model that has it in its name, and leave reasoning at default.`
      : `The review skill can't be used with "${value}" at its top. Fix that line, then run this again.`,
  branchNotPushed: (reason: string) =>
    withReason(
      "Couldn't push the branch. Check that you can push to this repository, then run `qawolf review init` again.",
      reason,
    ),
  commitFailed: (reason: string) =>
    withReason(
      "Couldn't commit the files. Fix what git says, then run `qawolf review init` again.",
      reason,
    ),
  foreignWorkflow: `There is already a ${reviewWorkflowPath} that \`qawolf review init\` didn't write, so nothing changed. Rename or delete it, then run this again.`,
  gitMissing: "Couldn't run git. Install it, then run this again.",
  noDefaultBranch: (reason: string) =>
    withReason(
      "Couldn't find the default branch. Check that you can reach the repository on GitHub, then run this again.",
      reason,
    ),
  noGitHubRemote:
    "No remote of this repository is on github.com. The review runs in GitHub Actions: push the repository to GitHub, then run this again.",
  notRepository:
    "This folder isn't in a git repository. Run `qawolf review init` inside the repository you want reviewed.",
  secretNotSet: (name: string) => `${name} was not added.`,
  stepFailed: (reason: string) =>
    `GitHub didn't do that, so it stays in the list. ${reason}`,
  listNotUpdated: (reason: string) =>
    `The list of steps in the pull request could not be updated. Run this again to try once more. ${reason}`,
  stopped:
    "Stopped, and no pull request was opened. Run this again to go on where you left off.",
  settingsNotApplied: `You've edited ${reviewWorkflowPath}, so your options weren't applied and nothing changed. Change it there, or delete it and run this again.`,
  workflowKept: `${reviewWorkflowPath} has your edits, so it was left as it is.`,
  inPlace: "Everything is in place. Nothing changed.",
  alreadyOpen: (url: string) =>
    `The pull request is already open and up to date: ${url}`,
  alreadyPushed: (branch: string, link: string) =>
    `\`${branch}\` is already pushed and up to date. Open the pull request: ${link}`,
  opened: (url: string) => `Opened ${url}`,
  updated: (url: string) => `Updated ${url}`,
  pushed: (branch: string, link: string) =>
    `Pushed \`${branch}\`. Open the pull request: ${link}`,
  wrote: (files: readonly string[]) => `Wrote ${files.join(" and ")}.`,
  noPullRequest: (reason: string) =>
    withReason("`gh` couldn't open the pull request.", reason),
  chose: (agent: string, why: string) => `Agent: ${agent}. ${why}`,
  stepsLeft: "What only you can do:",
  pullRequestText: (title: string, body: string) =>
    `Title of the pull request: ${title}\n\n${body}`,
} as const;
