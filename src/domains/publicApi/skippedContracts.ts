// Every name below is served by a hand-written command instead, and is listed
// so the generator does not mint a duplicate (flow.list is served by
// `qawolf flows list --remote`). That is the only reason to skip a contract: one
// whose input has no flag shape earns a place here once a hand-written command
// serves it, and until then stays out and lets the generator report what it
// cannot express.
//
// The whole `agent.*` family is hand-written as `qawolf agent`. Both verbs have
// a flag shape the generator could express, and a one-shot request-and-render is
// what it would give them. What they need instead is a `--follow` that stays and
// reads the session until it settles, and that puts the AI's question to the
// person watching and sends the answer back through the other verb. No value in
// a contract's input can make the generated handler loop, and no description of
// one endpoint can reach across to another.
//
// The whole `runner.*` family is hand-written as `qawolf runner`, and the whole
// family is listed. Some of these inputs carry a file list or an action union and
// have no flag shape at all; the ones that do need UX the generator cannot give
// them, such as an optional `--runner` resolved from flag, environment and stored
// default, a runner launched on demand and announced, a screenshot decoded into a
// file, and one verb served as three subcommands. Half the group generated beside
// the other half hand-written would read as two unrelated command sets sharing a
// prefix. The group is claimed as a whole here, so the contracts whose commands
// land in a later change are absent rather than generated in a shape the rest of
// the group does not match.
const handWrittenContractNames: readonly string[] = [
  "agent.get",
  "agent.send",
  "attempt.getAction",
  "attempt.getRequest",
  "attempt.getSnapshot",
  "attempt.investigate",
  "attempt.listActions",
  "attempt.listConsoleMessages",
  "attempt.listLogLines",
  "attempt.listRequests",
  "flow.list",
  "runner.evaluateSnippet",
  "runner.get",
  "runner.highlightSelector",
  "runner.importPackage",
  "runner.inspect",
  "runner.inspectMobile",
  "runner.launch",
  "runner.list",
  "runner.performAction",
  "runner.performActions",
  "runner.promoteSnapshot",
  "runner.readJournal",
  "runner.record",
  "runner.recordings",
  "runner.runFlow",
  "runner.stopRun",
  "runner.takeScreenshot",
  "runner.terminate",
];

const deprecatedContractNames: readonly string[] = ["automate"];

const notInPublicCliContractNames: readonly string[] = ["slack.post"];

/** Every contract the generator passes over. */
export const skippedContractNames: ReadonlySet<string> = new Set([
  ...handWrittenContractNames,
  ...deprecatedContractNames,
  ...notInPublicCliContractNames,
]);

// An optional boolean whose omission and `true` mean the same thing, so only
// `false` changes anything: each is offered as `--no-<flag>`, sending `false`
// when given and nothing when left out.
export const negatedFlagPaths: ReadonlySet<string> = new Set([
  "run.create.investigateFailures",
]);
