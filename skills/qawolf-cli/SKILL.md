---
name: qawolf-cli
description: Manage QA Wolf through the qawolf CLI. Use when asked to create, update, or list coverage requests, bug reports, or maintenance reports; start a run of flows or tags on the QA Wolf platform or read a run's results; list, set, or delete environment variables; manage environments, flows, or tags; run or list flows locally; authenticate; install the local runtime; or drive a live cloud browser (launch a runner, screenshot it, click and type on it, read its recorder) from a shell.
license: Apache-2.0
compatibility: Requires the qawolf CLI on PATH. Install it from @qawolf/cli or use a standalone binary from GitHub Releases.
---

# QA Wolf CLI

`qawolf` runs QA Wolf flows locally, calls the QA Wolf public API, and drives
interactive runners: live cloud pods holding a browser you can see and act on.

This file is an overview, not a reference. Before first using a command whose
flags are not shown here, run `qawolf <command> --help` once. The installed CLI
is authoritative for flags and always matches its version; reuse that syntax
for the rest of the task.

## Auth

Commands that talk to QA Wolf authenticate via the `QAWOLF_API_KEY`
environment variable (or stored credentials from `qawolf auth login`).
`read` and `write` commands require auth; `local` commands do not, unless
their table entry notes a flag that switches them to `read`.
Verify with `qawolf auth whoami`. Never print or log the key.

A team API key in the environment is the whole credential, including for the
`runner` group. Nothing needs a browser login, a session token or a held
connection, so a sandbox that can set one environment variable and make
requests to one host can do everything below.

Commands use `https://app.qawolf.com` by default. Set `QAWOLF_HOST_URL` to
target another deployment host, for example
`https://app.staging.example.com`. `QAWOLF_API_URL` is a separate API endpoint
and does not select the deployment host used by CLI commands.

Resolve the target environment once per task. Use `QAWOLF_ENVIRONMENT` when it
is set; otherwise select an id or alias from
`qawolf --json environment find` and reuse it. Shell invocations may not share
exported variables, so pass the selected environment explicitly instead of
rediscovering it. Check the command's help for its environment flag: variable
commands use `--environment-id`; `qawolf flows run` uses `--env`; and
`qawolf runner run` uses `--env-id`, which falls back to `QAWOLF_ENVIRONMENT`
when neither it nor `--env-file` is passed. To give one run a value the
environment does not hold, keep the environment and add
`--env-var NAME=VALUE`; it replaces the environment's value for that run only.

If multiple environments are returned and the task context does not identify
the target, ask instead of guessing. Do not default to the newest environment.

`qawolf environment listVariableNames` intentionally returns names only. A
listed name is enough to reference `process.env.NAME` in flow code; do not ask
for its value merely because the CLI does not return it.

Save a password, API key, token or one-time-code seed with
`qawolf environment setVariable --secret`; keep emails, usernames and URLs
readable.

## Interactive runners cost money

An interactive runner is a live pod holding a browser, and it is billed while it
runs. `qawolf runner launch` starts one; `qawolf runner run` starts one too when
no runner is already available, and says so when it does. Reading a runner
counts as activity, so `qawolf runner events --follow` left open keeps it alive
and billing. `qawolf runner terminate` is what ends it, so terminate a runner you launched
rather than leaving it to time out.

`qawolf runner launch` remembers its runner as this directory's default, so the
commands that follow need no `--runner`. Override that default for one command
with `--runner <id>`, or for a whole session with `QAWOLF_RUNNER_ID`.

Runner commands work in the workspace `qawolf auth switch` saved, which is
shared by every session on the machine. When more than one session may be
working in different workspaces, pass `--workspace-id <id>` to every runner
command instead of switching; it applies to that command only and is never
saved.

## Output

When consuming output programmatically, always pass `--json` (or `--agent`).
Human-formatted output is not stable across versions. Errors go to stderr;
a non-zero exit code means the command failed. Reuse successful read results
within a task unless a relevant write or target change could make them stale.

One exception to know about: on `qawolf runner events`, `--json` also switches
each printed line from the payload alone to the whole envelope (`sequence`,
`recordedAt`, `payload`). Both are JSON. Pass it when you want to page by
sequence, omit it when you want the payloads themselves.

A `--json` response shows you most of its own shape, so read it first.

`qawolf run get` is the exception worth reading about before you use it. A
suite run can hold hundreds of flows, so start with
`--flow-statuses failed` and widen only if you need the rest. Its
artifact URLs expire, its failure fields are absent from a passing run, and its
`traceUrl` downloads a Playwright trace that you can read as JSON without
opening the trace viewer. **Read
[`references/run-results.md`](references/run-results.md) before reporting on a
run's outcome or opening its trace.** If that path is not on your filesystem,
fetch it:
`https://raw.githubusercontent.com/qawolf/cli/main/skills/qawolf-cli/references/run-results.md`.

## Safety: reads vs writes

Read commands do not change team data, but some have operational effects noted
in their command entry. Write commands act on the real team. Do not invent
configuration or write speculative values; write only when requested or when
the task requires missing configuration whose exact value is known. A
successful write response is confirmation, so do not read immediately only to
verify it. Never blind-retry a write on timeout: it may have reached the server
the first time.

Two runner-specific costs to keep in mind. Launching a runner starts a billed
pod, so reuse one id rather than minting new ones per step, and stop a runner
when you are done. And `run`, `act` and `exec` may all have taken effect even
when their answer never arrives, so none of them is safe to blind-retry; `run`
is the expensive one, because a second submission bills a second run.

## Git-backed workflows

Inspect `git status` before publishing. Stage and commit only files changed for
the current task, preserve unrelated worktree changes, then push the task's
current branch.

The platform reads flows from the environment's flow code branch, not from your
task branch. `qawolf --json environment get` reports it as `flowCodeBranch`
(`name`, `syncStatus`, `lastSyncedCommitHash`). A flow has a platform page, an
id, and a place in `qawolf flows list --remote` only once it is on that branch
and the environment has reconciled the commit. To link or run a new flow on the
platform: integrate the flow code branch into your work, push the flow to that
branch, poll `environment get` until `lastSyncedCommitHash` includes your
commit, then read the flow's `flowId` and `url` from
`qawolf --json flows list --remote --env <environment> --include-drafts`. Send
that `url`; never guess a route and never send a repository link in its place.

## Teams

A team is a group of people in one workspace that owns flows, bug reports and
blockers. Read the team ids from `qawolf team list`. Where the table below says
to filter `flow.list` or `issue.find` by `teamIds`, use
`qawolf flows list --remote --env <environment> --team <teamId>` and
`qawolf issue find --team-ids <teamId>`. Pass `none` for the ones no team owns.

## Commands

<!-- commands-table:start — generated by `bun run generate`, do not edit -->

<!-- prettier-ignore -->
| Command | Kind | What it does |
| --- | --- | --- |
| `qawolf activity wait` | read | Wait on many QA Wolf AI (Tester) sessions and runs in one call. Pass every Tester session and run you are waiting on. The call returns as soon as any session replies or changes status or any run finishes or needs review, and reports every item with news. Send back open as the next call's input, and call again as soon as it returns. Pass waitSeconds above 45 only when your instructions say your client keeps the call open while progress arrives. |
| `qawolf agent get` | read | Read what the QA Wolf AI has said and whether it is still working |
| `qawolf agent send` | write | Ask the QA Wolf AI to do a piece of work, such as covering a journey or fixing a broken flow |
| `qawolf attempt get` | read | Get a finished run attempt: its run and flow status, its place among that flow's attempts in the run, the checks that failed in it, and signed links to its logs, trace, and video when they were captured. |
| `qawolf attempt inspect` | read | Inspect one kind of evidence for a finished attempt |
| `qawolf attempt investigate` | read | Summarize the evidence for one finished attempt |
| `qawolf auth login` | local | Authenticate with QA Wolf in a browser or with an API key |
| `qawolf auth logout` | local | Remove stored credentials |
| `qawolf auth switch` | local | Choose which workspace to work in |
| `qawolf auth whoami` | read | Show authentication status |
| `qawolf build create` | write | Create a build from a file uploaded with build.requestUpload. Reads the app ID, name, version and build number from the file before it answers, or refuses a file that isn't an app. Calling it again with the same buildId answers the build the first call created, unchanged: a repeated call's branch, commitSha and environment are ignored. |
| `qawolf build delete` | write | Delete a build. Runs never install a deleted build. Deleting an environment's latest build makes the previous one its latest. Runs install that build only if its file is still kept. On QA Wolf's cloud, the latest builds of static environments are always kept. Otherwise the newest 50 builds of each app and platform in an environment, and the newest 100 with no environment, are kept up to 180 days after upload; older ones are deleted 7 days after they fall out. The builds of a terminated preview environment are deleted 7 days after it terminates. Answers the build with deletedAt set. Deleting a deleted build answers it unchanged. |
| `qawolf build get` | read | Get a build: its app, platform, version and environment. Deleted builds are returned too. |
| `qawolf build list` | read | List the workspace's undeleted builds, newest first. With latestOnly, list what the environment's next run installs. |
| `qawolf build requestDownload` | read | Get a URL to download a build's file. Deleted builds can be downloaded while their file exists. Answers 404 when the file has expired. |
| `qawolf build requestUpload` | write | Get a URL to upload an app build: an .apk, .aab or .ipa, a Linux Electron app as an AppImage, .deb or .rpm, a Windows app as an .msi, or a Mac app as a .zip of its .app, up to 1 GB by default. PUT the file there with uploadHeaders, then call build.create with the buildId. |
| `qawolf build upload` | write | Upload an app file (.apk, .aab, .ipa, a Linux Electron .AppImage, .deb or .rpm, a Windows .msi, or a Mac .zip of the .app, up to 1 GB by default) and create a build from it. Runs build requestUpload, the PUT and build create in one step |
| `qawolf codeHostIntegration find` | read | List the workspace's code host integrations (GitHub or GitLab). A connected integration lets QA Wolf read repositories and receive the code host's webhooks. codeHostIntegration.listRepositories pages the repositories each integration covers. |
| `qawolf codeHostIntegration findForRepository` | read | Check whether QA Wolf can read a repository through the workspace's code host integrations, and what it can access: the repository's code and its pull requests. A CI job calls this before reporting a deployment to decide which changes to include. Not covered means QA Wolf only knows the changes the report includes; settingsUrl is where a workspace admin connects the code host. |
| `qawolf codeHostIntegration listRepositories` | read | List the repositories the workspace's code host integrations cover, alphabetical by full name. The list reflects the last sync from the code host; codeHostIntegration.find lists the integrations themselves. |
| `qawolf codingAgent getWebhook` | read | Get the workspace's coding agent webhook: its host, its status, and the last four characters of its signing secret. The URL is shown only to a caller who can change the webhook. QA Wolf never shows the full secret here. |
| `qawolf codingAgent removeWebhook` | write | Remove the workspace's coding agent webhook. QA Wolf deletes its URL and its signing secrets. New fixes then go to the GitHub workflow or the GitLab job. Only a signed-in admin of the workspace's organization can call it. |
| `qawolf codingAgent rotateWebhookSecret` | write | Replace the signing secret of the workspace's coding agent webhook, and return the new secret one time. Store it at once, because QA Wolf cannot show it again. Deploy it to your receiver in 24 hours or less: after that, QA Wolf signs with the new secret only. Only a signed-in admin of the workspace's organization can call it. |
| `qawolf codingAgent sendWebhookTest` | write | Send one signed test request with "test": true and a sample bug to the workspace's coding agent webhook, and return how the endpoint answered. A workspace can send one test every 10 seconds. Only a signed-in admin of the workspace's organization can call it. |
| `qawolf codingAgent submitWebhook` | write | Save the URL of the workspace's coding agent webhook. While the webhook is on, QA Wolf posts each fix of the workspace to it. The first save creates a signing secret and returns it one time. For the qawolf format, store it at once, because QA Wolf cannot show it again. The cursor-automation and claude-code-routine formats do not use it. A new URL for an existing webhook keeps the secret. Only a signed-in admin of the workspace's organization can call it. |
| `qawolf deployment find` | read | List the deployments QA Wolf has received for the workspace, newest first. A deployment arrives through a code host integration's webhook or through deployment.reportStatus, and is what a deployment loop evaluates against. deployment.listLoopEvaluations reports each loop's verdict for one deployment. |
| `qawolf deployment findLastDeployedCommit` | read | Find the commit of the last successful deploy QA Wolf received for an environment, so a CI job can collect the commits deployed since then without storing that commit itself. Only deploys that carry a commit count. It is a hint: QA Wolf still decides on its side which changes count for each loop, and trims changes from before the deploys that loop already checked, so starting a little early is safe. Answers no-earlier-deploy when there is none, in which case send no range rather than guess one. |
| `qawolf deployment listLoopEvaluations` | read | List the per-loop verdicts recorded when a deployment was evaluated against the workspace's loops. Each verdict says whether the loop matched, did not match with the reason per condition, or was never considered and why. Verdicts are a snapshot from evaluation time: editing or deleting a loop later does not change them. |
| `qawolf deployment listTriggerEvaluations` | read | Deprecated: use deployment.listLoopEvaluations instead. List the per-trigger verdicts recorded when a deployment was evaluated against the workspace's triggers. Each verdict says whether the trigger matched, did not match with the reason per condition, or was never considered and why. Verdicts are a snapshot from evaluation time: editing or deleting a trigger later does not change them. |
| `qawolf deployment reportStatus` | write | Report a deployment lifecycle status. A deployment's first success report evaluates loops asynchronously, and it is the only report that does: a loop added or unpaused later does not make an already reported deployment evaluate again. Report that deployment under a new providerDeploymentId to evaluate it against the current loops. The response contains the deployment only, not the resulting runs. |
| `qawolf doctor` | local | Diagnose problems running flows locally |
| `qawolf email find` | read | List the workspace's inbox, or its sent mail, newest first. Read a message body with email.get. |
| `qawolf email get` | read | Read one email of the workspace, with its plain text and HTML bodies. Use it to pull a sign-in code or a verification link out of a message. |
| `qawolf email getAttachment` | read | Read one attachment of a workspace email as base64 content, by file name or by position. email.get lists both. |
| `qawolf email listAddresses` | read | List the workspace's inbox addresses, alphabetical. A flow can sign up with a plus-suffixed form of any of them, and email.find reads what arrives. |
| `qawolf email registerAddress` | write | Register an inbox address for the workspace. Registering an address the workspace already has changes nothing. A refusal names the domains the workspace can use. |
| `qawolf email send` | write | Send an email from one of the workspace's inbox addresses, for example to exercise a flow that reacts to incoming mail. Returns the sent email; read it back with email.get. |
| `qawolf environment create` | write | Create an environment on the caller's team and return it in the environment.get shape. This can also create a branch on the team's connected Git provider. |
| `qawolf environment deleteVariable` | write | Remove one environment variable by name. Succeeds whether or not the variable existed. |
| `qawolf environment find` | read | List the team's environments, newest first. |
| `qawolf environment get` | read | Read a single environment's name, kind, release readiness status, flow-code branch and reconciliation state, run concurrency limit, and termination state. If flowCodeBranch exists, use its syncStatus for Git reconciliation and read lastSyncedCommitHash only when syncStatus is reconciled. |
| `qawolf environment getVariable` | read | Read the values of named environment variables in one call. Values are secrets. Names that do not exist go to missingNames and write-only secrets go to secretNames; neither fails the call. |
| `qawolf environment listVariableNames` | read | Use this to answer which QA Wolf environment variables are available to test code. Returns names only; values never leave the server. |
| `qawolf environment promote` | write | Declare a preview environment's work accepted, typically when its pull request merges: its flow changes are promoted into its base environment and the environment is terminated once they land. Returns the promotion in pending; poll promotion.get to learn how it settled. Calling again while a promotion is open returns that promotion. A conflict settles the promotion conflicted and cancels the environment's in-progress runs; promotion.get names the conflicting paths. Use environment.terminate instead when the work is abandoned. |
| `qawolf environment setVariable` | write | Create or replace an environment variable. If the user asks to create one for "my email" without naming it, use DEFAULT_EMAIL. The value is never returned. |
| `qawolf environment terminate` | write | Terminate a preview environment, typically when its pull request closes without merging: its flow changes are not promoted into its base. Returns the environment, now terminated. A terminated environment cannot be terminated again. Use environment.promote instead when the work is accepted. |
| `qawolf environment update` | write | Update an environment owned by the caller's team and return it in the environment.get shape. Omitted fields remain unchanged. |
| `qawolf feature find` | read | List the features on a workspace's feature map, the map of its app QA Wolf keeps: each with its id, the areas it sits in and the flow that tests it. Filter by name, which also matches a feature's earlier names, or by area. Archived features and ones found on a pull request that has not merged are left out. Use feature.get to read one feature by id. |
| `qawolf feature get` | read | Read one feature of a workspace's feature map by id: its areas, description, the flow that tests it and whether it is still on the map. An id of a feature merged into another reads as the feature it was merged into, so the featureId answered can differ from the one asked for. An archived feature reads with its archiveReason. |
| `qawolf file delete` | write | Delete files from the workspace's team storage, by path or a whole folder. A delete can't be undone, and flows that read a deleted file fail. Folders QA Wolf keeps for its own data are refused. |
| `qawolf file list` | read | List the files in the workspace's team storage, which flows read from `TEAM_STORAGE_DIR`: each file's path, size and upload time, sorted by path. Folders QA Wolf keeps for its own data are left out. |
| `qawolf file requestDownload` | read | Get a URL for reading a file out of the caller's team storage. Answers 404 when nothing is stored at that path. |
| `qawolf file requestUpload` | write | Get a URL to put a file into team storage: a spreadsheet of journeys, anything too large to paste. PUT with the returned contentType, then name the returned filePath in filePaths. |
| `qawolf file upload` | write | Upload files or folders into team storage, where flows read them from TEAM_STORAGE_DIR. Runs file requestUpload and the PUT for every file in one step |
| `qawolf flow addTag` | write | Assign an existing tag to the selected flows. Create tags with tag.create. Flows that already carry the tag are reported in skippedFlows. |
| `qawolf flow findByCalledEndpoints` | read | Find the environment's web flows whose passed runs called these endpoints. Name endpoints as page or API routes and as tRPC or GraphQL operations; matches come from the endpoints QA Wolf recorded, and a flow drops out of an endpoint 31 days after a passed run last called it. When no flow of the environment has endpoint data yet, emptyReason is no-endpoint-data, and an empty list then doesn't mean no flow calls them. |
| `qawolf flow getHistory` | read | List one flow's results across runs in an environment, newest first, with status, attempts, duration, diagnosis, and do-not-investigate marks. Use it to spot flakiness, failure streaks, and duration trends. |
| `qawolf flow removeTag` | write | Remove a tag from the selected flows. Succeeds whether or not each flow carried the tag; the flows that did not are reported in skippedFlows. |
| `qawolf flow update` | write | Move a flow between draft and active readiness, or place it on a team. The other statuses shown in the app are derived and cannot be set. A team is a group of people in one workspace that owns flows, not the workspace. |
| `qawolf flows list` | local (read with --remote) | List flows matching [pattern] from the local project, or from a QA Wolf environment with --remote |
| `qawolf flows pull` | read | Download an environment's flows into the local .qawolf/<env>/ cache |
| `qawolf flows run` | local (read with --env) | Run flows matching [pattern], or every flow when omitted; with --env, pull missing flows from that QA Wolf environment |
| `qawolf init` | local | Scaffold a QA Wolf project in the current directory |
| `qawolf install` | local | Install every runtime dependency the project's flows need |
| `qawolf install android` | local | Install Android system images, AVDs, and the Appium driver used by the project's Android flows |
| `qawolf install browsers` | local | Install Playwright browsers used by the project's web flows |
| `qawolf install clear` | local | Remove the managed runtime cache (all installed runtime versions) |
| `qawolf investigation get` | read | Read what the QA Wolf AI investigating a run has concluded: one finding per cause of its failures, with the question waiting for a person and any answer or dispute the investigation hasn't acted on yet. A run that automatic investigation does not cover answers status "not-enabled". |
| `qawolf investigation question answer` | write | Answer the questions the QA Wolf AI investigating a failed run is waiting on, as the signed-in person. List the questions with investigation.question.find, and answer only with the person's approval. The first answer to a question wins, and the investigation acts on it. Only a person's own sign-in or user API key can answer; a team or organization key cannot. |
| `qawolf investigation question find` | read | List the questions the QA Wolf AI investigating failed runs is waiting for a person to answer, across a workspace's runs. Each question names its run, flows, details and offered answers. To answer them, call investigation.question.answer with the run and the person's answers. |
| `qawolf issue addFlows` | write | Add flows to a coverage request owned by the caller's team. Flows already covered stay covered. Bug reports and blockers link to flows through the runs that reproduce them; use run.diagnose to record one. |
| `qawolf issue attachFiles` | write | Attach files from the team's storage to a bug report or coverage request owned by the caller's team, for example the files a bug was reproduced with or the test data a flow should use. Files already attached stay attached. Upload a file with file.requestUpload first. |
| `qawolf issue comment` | write | Comment on a bug report, blocker (issue type `maintenance`), or coverage request owned by the caller's team. The comment changes nothing else on the issue, such as its status or priority. |
| `qawolf issue create` | write | Create a bug report, blocker (issue type `maintenance`), or coverage request issue for the caller's team. A user can create a blocker only when they can see the workspace's blockers; a team or organization API key credits it to the workspace's automation user. Link its failed flows afterwards with run.diagnose, except flows already marked do not investigate (DNI), since run.diagnose replaces that mark. |
| `qawolf issue find` | read | List the team's bug reports, blockers, or coverage requests, newest first. |
| `qawolf issue get` | read | Get an issue by id. |
| `qawolf issue getPriorityRules` | read | Get the rules for choosing a new bug report's priority. |
| `qawolf issue listActivity` | read | List an issue's activity, oldest first: creation, status and priority changes, and the flows that started or stopped reproducing it. Use it to measure time to fix or to find issues that came back. |
| `qawolf issue listComments` | read | List the comments on a bug report, blocker (issue type `maintenance`), or coverage request, oldest first, with who wrote each one. |
| `qawolf issue markFixReadyForReview` | write | Mark the pull request of the bug's fix ready for review, so the code host asks its code owners. QA Wolf opens its own pull request ready for review. This changes a draft that the team's agent opened, or one that a person converted to a draft. Only a QA Wolf session that a loop started can call it. Refused as no-fix-pull-request when the bug's fix has no open pull request. |
| `qawolf issue removeFlows` | write | Remove flows from a coverage request or remove bug report or blocker reproductions in an environment. Unlinked flows are left alone. Reports auto-close when no active reproductions remain and auto-close is enabled. For reports, omit environmentId only when each selected flow is linked in at most one environment. |
| `qawolf issue reopen` | write | Reopen a bug report that was resolved in the last 7 days, and choose whether QA Wolf may resolve it again on its own. The reopened bug report is inProgress when a flow still reproduces it, and pending otherwise. Refused for a blocker, a coverage request, a bug report that is not resolved, and one resolved more than 7 days ago. |
| `qawolf issue requestFix` | write | Hand a bug report to the team's own coding agent, which fixes it in the team's CI. Only a QA Wolf session that a loop started can call it, when the loop's instructions use /coding-agent. A bug has one open fix: a second request returns that fix. |
| `qawolf issue retryFix` | write | Ask the team's coding agent for one more try at a bug that the check of its fix still shows. QA Wolf sends the same agent the failure of the check's run, as a new fix on a new branch, and checks again. Only a QA Wolf session that a loop started can call it, when the loop's instructions ask for it. A bug gets one extra try at most. Refused as bug-not-still-showing when the check of the bug's fix does not show the bug, and as no-tries-left after the extra try. |
| `qawolf issue saveAssigneeRule` | write | Save an automatically inferred bug assignee as a permanent routing rule on the bug's team so future bugs in the same area route to that person. Requires a signed-in user. |
| `qawolf issue update` | write | Update an issue owned by the caller's workspace, place a bug report or a blocker on a team, or set who has a bug report. Omitted fields remain unchanged. |
| `qawolf issueTracker addJiraRoutingRule` | write | Send new bugs found in a QA Wolf environment, by flows in a folder, or by flows with a tag to a synced Jira project. Adds one rule; the project's other rules stay. Bugs already filed stay where they are. |
| `qawolf issueTracker chooseDefaultJiraProject` | write | Make a synced Jira project the default: the one new bugs go to when no rule picks a project, or when rules pick several. The project must be syncing. |
| `qawolf issueTracker chooseJiraNewIssueDefaults` | write | Change what Jira issues QA Wolf files get in any project bugs sync with: the title prefix, assignee, epic, labels, labels per QA Wolf environment and the values of Jira fields, such as a due date some days after the bug is filed, and the field values it sends when it resolves or cancels an issue, such as a resolution. Checks the settings against Jira first and saves nothing when Jira would refuse them. |
| `qawolf issueTracker chooseLinearNewIssueDefaults` | write | Change what new Linear issues QA Wolf files get: the assignee, start status, labels, and labels per QA Wolf environment. Checks them against Linear first and saves nothing when Linear would refuse them. |
| `qawolf issueTracker getGitHubRepositories` | read | Read the GitHub repositories QA Wolf has on record for its GitHub App, and whether QA Wolf files new bugs in each. Two-way sync with GitHub Issues needs bug filing on for the repository it syncs with. |
| `qawolf issueTracker getJiraProjects` | read | Read the Jira projects bugs sync with: which one is the default, and the rules that send bugs from an environment, a flow folder or a flow tag to another project. Also lists the other Jira projects bugs could start syncing with, by id, name and key. |
| `qawolf issueTracker getSettings` | read | Read what the issues QA Wolf files in Linear or Jira get, such as the assignee, labels, status or epic, with names next to tracker ids, and the choices each setting can take. When bugs sync with several Jira projects, this reads the default one unless targetId names another; with several Linear teams, the default one. |
| `qawolf issueTracker getSetup` | read | Read how far a workspace got setting up bug sync with Linear, Jira, GitHub Issues or Asana: whether the tracker is connected, whether sync is on, and what is left to do. |
| `qawolf issueTracker linkJiraSite` | write | Link the Jira site a link from the QA Wolf for Jira app points to, to a workspace, which connects Jira. Only an admin of the workspace's organization can link a site, with their own user API key. A QA Wolf session, or an app signed in to QA Wolf on the user's behalf, is refused: the user opens the link while signed in to QA Wolf instead, or, in the QA Wolf app chat, confirms the site on the card that links it. Name the site to the user and have them confirm it before linking. |
| `qawolf issueTracker readJiraSiteLink` | write | Read which Jira site a link from the QA Wolf for Jira app points to, without linking it, to name that site to the user. Only the user links it: with their own user API key through issueTracker.linkJiraSite, by opening the link while signed in to QA Wolf as an admin, or, in the QA Wolf app chat, on the card that links it. |
| `qawolf issueTracker refreshGitHubRepositories` | write | Read the repositories QA Wolf's GitHub App can reach from GitHub again, and add the ones it gained access to since. Use it when a repository the user names is not in issueTracker.getGitHubRepositories. Returns the repositories QA Wolf has on record for the app, marking the ones GitHub no longer lists as not reachable. |
| `qawolf issueTracker removeJiraRoutingRule` | write | Stop sending new bugs to a Jira project by one of its rules, as issueTracker.getJiraProjects lists them. The project's other rules stay, and bugs already filed stay where they are. |
| `qawolf issueTracker startConnecting` | write | Start connecting Linear, Jira, GitHub Issues or Asana to a workspace, or reconnecting it. Returns a sign-in link for Linear or Asana, or the steps that connect Jira or GitHub, each with its link and whether QA Wolf sees it done. Only the user can take these steps. |
| `qawolf issueTracker startGitHubBugFiling` | write | Turn bug filing on for a GitHub repository, as Add or Resume filing does on the GitHub Issues card of the Integrations page. Changes nothing else about the repository. Until two-way sync is on, QA Wolf files each new bug in every repository with filing on; once it is on, only in the repository it syncs with. Safe to repeat. |
| `qawolf issueTracker startSyncingJiraProject` | write | Start syncing bugs with another Jira project, next to the ones the workspace already syncs with. Jira sync must already be on. New bugs go to it only once a rule sends them there, or once it is the default. Safe to repeat: a repeat resumes what did not finish, and a project that stopped syncing before syncs again. |
| `qawolf issueTracker stopGitHubBugFiling` | write | Stop bug filing for a GitHub repository, as Stop filing does on the GitHub Issues card of the Integrations page. Changes nothing else about the repository. Refuses the repository two-way sync files in, since new bugs would then reach no repository. Safe to repeat. |
| `qawolf issueTracker stopSyncingJiraProject` | write | Stop syncing bugs with a Jira project and drop its rules. Bugs already filed there stay linked. The default project cannot stop syncing: choose another default first. |
| `qawolf issueTracker turnOnSync` | write | Turn on two-way bug sync with Linear, Jira, GitHub Issues or Asana, once QA Wolf's own connection to it works. Safe to repeat: a repeat resumes what did not finish. Asks for a choice when the tracker has several teams, projects or repositories, or when a Jira project has no Bug issue type. |
| `qawolf legacyTrigger find` | read | List a workspace's legacy per-environment triggers; trigger.find lists the current ones. For migration only; it goes when legacy triggers go. adaptiveFlowSelection becomes a generativeSuite action, which takes no tags. |
| `qawolf legacyTrigger pause` | write | Pause one legacy trigger, the older per-environment kind, so it stops firing; use trigger.pause for a current one. Its copies in pull request environments pause too. For migration only; it goes when legacy triggers go. |
| `qawolf legacyTrigger resume` | write | Resume one legacy trigger, the older per-environment kind; use trigger.resume for a current one. Its copies in pull request environments resume too, and a scheduled one jumps to the next upcoming slot even if it was not paused. For migration only; it goes when legacy triggers go. |
| `qawolf loop create` | write | Create a loop. A schedule loop fires on a cadence; a deployment loop fires on matching deployments; an issue loop fires when a bug, blocker (maintenance), or coverage request changes; a pullRequest loop fires on matching pull request events; a build loop fires when a matching build is uploaded; a trackerIssue loop starts a QA Wolf session when an issue is created in one Linear team or Jira project the workspace connected; issues that QA Wolf's issue sync files, and issues any loop's sessions create, do not start it. Its action runs flows, or, as startAgent, starts a QA Wolf session that carries out instructions. A startAgent loop made with a team API key has no owner, so it stays paused until a person calls loop.takeOwnership or claims it in the app. |
| `qawolf loop delete` | write | Delete a loop permanently. Runs and sessions it already created are kept. To stop a loop without losing it, use loop.pause. |
| `qawolf loop find` | read | List the workspace's loops, newest first. |
| `qawolf loop get` | read | Get one loop by id. |
| `qawolf loop getState` | read | Read a loop's saved JSON state from earlier runs, such as last week's report counts, a Slack messageId to edit in place, or previously alerted bugs. |
| `qawolf loop listFirings` | read | List when a loop fired and what each firing started: a run, a QA Wolf session, or nothing and why. |
| `qawolf loop listIssueSources` | write | List the Linear teams and Jira projects a loop can watch for created issues, each with the `source` that loop.create takes. Linear and Jira are listed separately, and each says when it is not connected or did not answer. May renew QA Wolf's expired access to Linear or Jira; if the tracker refuses, its connection is marked as needing to be reconnected. It changes no loop, issue or setting. |
| `qawolf loop pause` | write | Pause a loop so it stops firing automatically. Pausing is idempotent. |
| `qawolf loop resume` | write | Resume a paused loop. A schedule loop restarts from the next upcoming slot: slots missed while paused do not run. |
| `qawolf loop runNow` | write | Fire a loop once on demand (Run now). Works on a paused loop too, and does the same as any other firing, except that a run it starts is not linked to the deployment or its pull request. A build loop fires on the build named by buildId, and its runs install that build. Follow the firing with loop.listFirings. |
| `qawolf loop setState` | write | Save a small JSON object (up to 64 KB) for a loop's future runs, such as this period's report metrics, a posted Slack messageId to edit later, or alerted bug ids. |
| `qawolf loop takeOwnership` | write | Take ownership of a loop as the signed-in user. Requires a user API key or OAuth session; lifts a no-owner or owner-left-team pause so the loop can run. |
| `qawolf loop update` | write | Replace a loop's configuration. Every configuration field is written, so read the loop first and send its definition back with your changes applied. isPaused and description are kept when omitted, and so are a smart smoke startAgent action's skills and run options. |
| `qawolf mcpServer connect` | write | Start connecting an MCP server from the workspace's catalog, such as Linear, so Tester can use its tools. Returns a sign-in link to show the user. |
| `qawolf member linkIdentity` | write | Link an unmatched Slack, Linear, GitHub, GitLab, Jira, or Microsoft Teams account to an active organization member. Requires a signed-in user with organization membership management access. |
| `qawolf member list` | read | List organization members with their connected Slack, Linear, GitHub, GitLab, Jira, and Microsoft Teams accounts, plus unmatched external accounts that can be linked. Requires a signed-in user with organization membership access. |
| `qawolf member unlinkIdentity` | write | Remove a manually linked Slack, Linear, GitHub, GitLab, Jira, or Microsoft Teams account from an organization member. Requires a signed-in user with organization membership management access. |
| `qawolf narratedRecording get` | read | Get a narrated recording's voiced video: its video page URL, its export status, and, once the export is ready, its duration and signed links to the mp4 with the voiceover baked in and its subtitles. Signed links stop working at video.expiresAt; the video page URL stays stable. While exportStatus is pending, check again later. |
| `qawolf promotion answerQuestions` | write | Answer every question QA Wolf asked about a promotion's current conflict, at once, and hand it back to QA Wolf, which updates the flows the way they were answered and promotes them. Refused while the promotion is not waiting on a person, and for an answer to a question QA Wolf has since asked anew. Picking an answer that reports a bug files nothing on its own. Returns the promotion. |
| `qawolf promotion find` | read | List environment promotions, newest first. A promotion moves the flow changes made in a head environment into its base environment. Filter by status conflicted to find the promotions whose conflicts still need a resolution. |
| `qawolf promotion get` | read | Read one environment promotion: its status, the conflicting paths and commit hashes while it is conflicted or resolving, the commit it landed when promoted, and the AI task resolving it. Poll it after environment.promote to learn how the promotion settled. It does not serve file contents; a resolver reads both branches from the flow code repository. |
| `qawolf promotion resolve` | write | Submit the resolution of a conflicted promotion: either commitHash, a pushed commit that holds the resolved files, or the full resolved contents of every conflicting path to keep and every conflicting path to delete. With commitHash, QA Wolf reads each conflicting path from that commit, which must contain both commits of the conflict. With writes and deletes, they must together cover exactly the paths in the promotion's conflict. Both expected commit hashes must match the conflict's; if a branch moved since, the call is refused as stale-conflict and promotion.get has the current conflict. If the base environment has been terminated, the call is refused as target-environment-gone and the promotion can no longer be resolved. Returns the promotion in resolving; poll promotion.get until it is promoted, or conflicted again if the branches moved while it applied. |
| `qawolf report summary` | read | Summarize a workspace's quality over a period (default 7 days): flow pass rate and passing/failing/maintenance counts across static environments, flows automated in the period, open bug reports, and open blockers. The dashboard field adds what the app's Dashboard counts over the last whole days: flow runs a day, pull requests tested, how the failures ended, bug reports found whatever their state is now, and each environment's flows by the state of their last run. Use this to build Slack reports, email digests, or PR summaries in one call. |
| `qawolf review init` | write (GitHub only, no QA Wolf login; local with --no-pr) | Set up QA Wolf Code Review in one pull request |
| `qawolf run acceptScreenshotBaseline` | write | Make the new screenshot of a failed screenshot comparison the baseline, so later runs compare with it. Use it only when the difference is an intended change of the app, not a bug, noise, or a page that was not ready. When the comparison has a comparedEnvironment, only the run's environment's own baseline changes, along with what its previews fall back to; otherwise every environment of the workspace without its own baseline compares with the new baseline. Refuses without changing anything when the baseline changed since the run. |
| `qawolf run create` | write | Create a run for the selected flows and/or tags in an environment. |
| `qawolf run diagnose` | write | Link failed flows in a run to an existing bug report or blocker owned by the caller's team, recording them as its reproductions. It does not explain why a run failed; read investigation.get or attempt.get for that. The issue's type selects the diagnosis. Each flow must have failed in the run. Pass failures to diagnose an attempt's failures one by one, for an attempt that failed on several checks. A flow that is already diagnosed in the run moves to this issue, and may stay linked to other open reports. The diagnosis appears on the run, and the reproduction appears under the issue's reproductions. Coverage requests cannot be diagnosed; use issue.addFlows to cover flows instead. On a blocker, a flow tagged Exploratory is not tied and is listed in skippedFlows; a call whose flows are all tagged Exploratory is refused with flow-tagged-exploratory. |
| `qawolf run find` | read | List an environment's recent runs, newest first, including failed-attempt discovery metadata. |
| `qawolf run get` | read | Get a run's status, per-flow results, links, and how many of its bugs are blocking. Call it without waitSeconds for an immediate answer. To wait on a run that is still queued or running, pass waitSeconds up to 45: the server holds the check open and answers the moment the status changes. A held check also waits while the run is still being created. After a held check returns, call again only while status is queued or running. Stop waiting on the run when status is passed, failed, canceled, or superseded. A flow can still be running after its run reads failed. To get its result, check once a minute with flowStatuses ["queued", "running"] and no waitSeconds until it is gone, then once without the filter. |
| `qawolf run listScreenshotComparisons` | read | List the screenshot comparisons that failed a run's flows, with the expected, actual and diff images of each. Only comparisons that caused a failure are listed: a screenshot that differs within tolerance, or that differs on a line that did not fail, is left out. Each comparison tells whether its baseline changed since the run, whether the baseline still passes in other environments, and whether a person already approved the new screenshot in another environment. The image URLs expire after a few minutes; fetch the preview URLs to look at the images. The first call for an image makes its missing JPEG preview and keeps it in team storage, so later calls reuse it. |
| `qawolf run optOutOfInvestigation` | write | Mark failed flows in a run as "do not investigate" (DNI): the failures need no bug report or blocker. Each flow must have failed in the run and still be under investigation, or, in a run for a pull request whose QA Wolf Test Results check blocks merging, be diagnosed as a bug: the flow leaves that run's bug report, which stays open. A flow diagnosed as maintenance, or already opted out, cannot be opted out. A team or organization key records the opt-out as the workspace's automation user. To link a failure to a report instead, use run.diagnose. |
| `qawolf run reattempt` | write | Request new attempts for a run's flows. A flow is eligible once its result is failed or canceled and QA Wolf's automatic retries have finished. A flow that kept failing in later runs is attempted in the latest of them, because that is the run carrying the failure, so read reattemptedInRunIds for where each attempt landed. A fully investigated run no longer accepts reattempts, except where the QA Wolf Test Results check blocks merges: there, the run of the latest commit of a pull request into the default branch still accepts flows whose code changed since they failed, along with flows that never ran because those failed, up to 3 times each. Pass the fix as afterCommit. That check updates a few seconds after the new attempts finish, so wait for the run with activity.wait before reading it. Attempts install the builds the run installed, so the request is refused once the file of one of them is gone: upload it again and create a new run. Attempts run with the flow code the environment has synced when the request arrives: after publishing a fix, pass afterCommit so the request waits for that commit instead of rerunning older code. Poll run.get for results, or pass aiTaskId or chatSessionId to be notified when they settle. |
| `qawolf run restoreScreenshotBaseline` | write | Undo a screenshot baseline change that accepted a failed comparison of the run: put back the baseline it replaced, so later runs compare with the old baseline again. Use it when a person disputes a baseline the AI accepted. Refuses without changing anything when the baseline changed again since. |
| `qawolf run stop` | write | Stop a run, including its queued flows and automatic retries. Stopping is asynchronous and can update run-status messages and commit statuses in connected integrations. Repeated requests are safe, and finished runs keep their results. A run that is still being created returns not found; retry once run.get returns the run. If run.get returns a different runId, use that ID. Poll run.get for results. |
| `qawolf runner act` | write | Perform one raw action on a runner's screen. A browser runner takes click, double_click, scroll, move, drag, keypress, navigate and type; a mobile runner takes tap, swipe, fill and type. A browser runner answers mobile actions with action-not-supported-on-browser; a mobile runner answers the other browser actions with action-not-supported-on-mobile. Use - to read a whole action as JSON from stdin |
| `qawolf runner actions` | write | Perform a sequence of up to ten raw actions on a runner's screen in one request, as a JSON array of the same actions `runner act` takes. Use - to read the array from stdin. Actions run back to back, so batch only steps whose targets are on the screen you last saw, and end the sequence at the step that changes the page. Each result carries an effect: performed, not-performed, or unknown when the runner stopped answering and the action may have landed |
| `qawolf runner events` | read | Print a runner's journal, one entry per line. QA Wolf writes console, network, recorder, run-events, run-logs, run-status |
| `qawolf runner exec` | write | Evaluate a snippet against a runner's live page. Use - to read the snippet from stdin |
| `qawolf runner highlight-selector` | write | Highlight what a selector matches on a runner's live page, so the next screenshot shows it. Omit the selector to clear the highlight |
| `qawolf runner import-package` | write | Install a package into a runner's live run, so a snippet or a selection can import it |
| `qawolf runner inspect contexts` | read | List the WebView contexts available, and which is current |
| `qawolf runner inspect element-html` | read | Print the HTML of the first element a selector matches |
| `qawolf runner inspect elements` | read | Find elements at a screen point, carrying some text, or matching a selector |
| `qawolf runner inspect page-html` | read | Print the page's HTML, simplified for a model to read |
| `qawolf runner inspect page-source` | read | Print the current context's page source, as a tree |
| `qawolf runner inspect session` | read | Print the Appium session's status: ready, or why not |
| `qawolf runner inspect variable` | read | Print a top-level variable's value from the running workflow |
| `qawolf runner keepalive` | read | Reset a runner's inactivity clock, for a caller that pauses between actions |
| `qawolf runner launch` | write | Launch an interactive runner and make it this directory's default |
| `qawolf runner list` | read | List the runners running on your team |
| `qawolf runner list-recordings` | read | Read a page of published video recordings, including after the runner terminates. Platform URLs persist; video URLs expire |
| `qawolf runner promote-snapshot` | write | Accept a run's screenshot as the new baseline for an image diff, on the runner that produced it |
| `qawolf runner record auto` | write | Enable or disable automatic recording for subsequent full runs |
| `qawolf runner record start` | write | Start manual video capture across runs. Requires a ready screen and suppresses automatic capture until stopped |
| `qawolf runner record status` | read | Show the active recording and automatic recording setting |
| `qawolf runner record stop` | write | Stop the recording with this UUID and publish it. Retrying cannot stop a later recording |
| `qawolf runner run` | write | Run a flow on an interactive runner, shipping the flow and what it imports |
| `qawolf runner screenshot` | read | Save a JPEG of an interactive runner's screen to a file, or write it to stdout with --out - |
| `qawolf runner stop-run` | write | Stop what a runner is currently executing, leaving the runner up |
| `qawolf runner terminate` | write | End an interactive runner, and the pod it runs on with it |
| `qawolf skill get` | read | Read a QA Wolf skill: the instructions a coding agent follows for one kind of QA Wolf work. The reply carries the skill's SKILL.md and every file under its references directory, so nothing else has to be fetched for it. Read the skill before starting the work it covers and follow it. A link in the reply of the form ../<skill>/SKILL.md names another skill, which this call reads by that name. |
| `qawolf skill list` | read | List the QA Wolf skills, each with its name and the description that says when to use it. A skill is the instructions a coding agent follows for one kind of QA Wolf work, such as onboarding an application, creating a flow, repairing a failing flow, or setting up triggers. Call this before any QA Wolf work, pick the skill whose description matches the request, and read it with skill.get. |
| `qawolf slack addReaction` | write | Add an emoji reaction to a Slack message, or to a bug's Slack post by the bug's issue ID. Answers already-added when QA Wolf already reacted with that emoji. A refusal adds nothing and says why. |
| `qawolf tag create` | write | Create a tag on the caller's team. Tags select flows in run.create. |
| `qawolf tag list` | read | List the team's tags, alphabetical by name. Tag names select flows in run.create. |
| `qawolf team addMembers` | write | Add people to a team, each by email or by name. A team is a group of people in one workspace that owns flows, bug reports and blockers. It is not the workspace, which other calls sometimes call the team. Slack groups and Linear teams are added in the app. A person or a workspace API key can change a team. An organization API key is refused. |
| `qawolf team configureAutomaticTeams` | write | Turn automatic teams on or off for a workspace. A team is a group of people in one workspace that owns flows, bug reports and blockers. It is not the workspace, which other calls sometimes call the team. Turning it on syncs automatic teams from matching integrations and unowned flow folders. Turning it off removes only unedited automatic teams. Requires a signed-in user. |
| `qawolf team create` | write | Form a team in a workspace. A team is a group of people in one workspace that owns flows, bug reports and blockers. It is not the workspace, which other calls sometimes call the team. QA Wolf then places on it the flows that its owns text describes. A person or a workspace API key can form a team. An organization API key is refused. |
| `qawolf team delete` | write | Disband a team. A team is a group of people in one workspace that owns flows, bug reports and blockers. It is not the workspace, which other calls sometimes call the team. Its flows, bug reports and blockers lose it, and QA Wolf places them again. A person or a workspace API key can disband a team. An organization API key is refused. |
| `qawolf team list` | read | List the teams of a workspace: each with what it owns, how many flows it owns and its members. A team is a group of people in one workspace that owns flows, bug reports and blockers. It is not the workspace, which other calls sometimes call the team. Filter flow.list and issue.find by teamIds to read a team's flows, bug reports and blockers. |
| `qawolf team removeMembers` | write | Remove members from a team. A team is a group of people in one workspace that owns flows, bug reports and blockers. It is not the workspace, which other calls sometimes call the team. A person or a workspace API key can change a team. An organization API key is refused. |
| `qawolf team syncAutomaticTeams` | write | Sync automatic teams for a workspace from connected integrations and unowned flow folders. A team is a group of people in one workspace that owns flows, bug reports and blockers. It is not the workspace, which other calls sometimes call the team. Does nothing when automatic teams are turned off. Requires a signed-in user. |
| `qawolf team update` | write | Change the name, the owns text or the default flag of a team, in one change. A team is a group of people in one workspace that owns flows, bug reports and blockers. It is not the workspace, which other calls sometimes call the team. Omitted fields stay as they are. A person or a workspace API key can change a team. An organization API key is refused. |
| `qawolf trigger create` | write | Deprecated: use loop.create instead. Create a trigger, which the app calls a loop. A schedule trigger fires on a cadence. A deployment trigger fires when a matching deployment is reported. An issue trigger fires when a bug, a blocker (maintenance) or a coverage request changes. Its action runs flows, or, as startAgent, starts a QA Wolf session that carries out its instructions. To fix each new bug, send kind "issue", issueType "bug", issueEvent "created", and an action of kind "startAgent" with the instructions to follow. A startAgent trigger made with a team API key has no owner, so it stays paused until a person takes ownership of it in the app. |
| `qawolf trigger delete` | write | Deprecated: use loop.delete instead. Delete a trigger permanently. The runs it already created are kept. To stop a trigger without losing it, use trigger.pause. |
| `qawolf trigger find` | read | Deprecated: use loop.find instead. List the team's triggers, newest first. |
| `qawolf trigger get` | read | Deprecated: use loop.get instead. Get one trigger by id. |
| `qawolf trigger listFirings` | read | Deprecated: use loop.listFirings instead. List when a trigger fired and what each firing started: a run, a QA Wolf session, or nothing and why. |
| `qawolf trigger pause` | write | Deprecated: use loop.pause instead. Pause a trigger so it stops firing. Pausing is idempotent. A team whose triggers are all paused reports no trigger activity at all. |
| `qawolf trigger resume` | write | Deprecated: use loop.resume instead. Resume a paused trigger. A schedule trigger restarts from the next upcoming slot: the slots it missed while paused do not run. |
| `qawolf trigger runNow` | write | Deprecated: use loop.runNow instead. Fire a trigger once by hand. It works on a paused trigger too, and does the same as any other firing, except that a run it starts is not linked to the deployment or its pull request. Follow the firing with trigger.listFirings. |
| `qawolf trigger update` | write | Deprecated: use loop.update instead. Replace a trigger's configuration. Every configuration field is written, so read the trigger first and send its definition back with your changes applied. isPaused and description are kept when omitted, and so are a smart smoke startAgent action's skills and run options. |
| `qawolf usage breakdown` | read | Show where credits went over a range of UTC days, grouped by time, workspace, environment, platform, source, trigger or user. Use it to find what uses the most credits, or to build a usage dashboard. Credits only, no dollar amounts. |

<!-- commands-table:end -->

Kinds: `read` calls the QA Wolf API without changing anything; `write`
changes team state; `local` only affects this machine. A parenthesized
note like `local (read with --remote)` means that flag makes the command
call the QA Wolf API and require auth.

## Asking QA Wolf to do the work: the `agent` group

`qawolf agent send "<what you want>"` is the one verb that starts work from
nothing. Every other write acts on a flow, run or issue that already exists.
Name the journey, the part of the app it covers, and anything the AI cannot
discover for itself, such as a test account, a feature flag, or how to reach a
staging environment. For a long message, put it in a file and pass
`"$(cat prompt.md)"`, so shell quoting cannot split it into arguments.

`--environment-id <id-or-alias>` picks the environment and reads
`QAWOLF_ENVIRONMENT`. A credential that is not bound to one workspace, such as
an organization or user API key, needs `--workspace-id`.

To give the AI a file, such as a spreadsheet of journeys, upload it first with
`qawolf file requestUpload --file-name <name>`, PUT the bytes to the returned
URL with the returned content type, then pass the returned path as
`--file-paths <path>` on the send. The AI reads it from storage, so a plan of
hundreds of journeys costs nothing to send. Up to 20 paths per send.

The work runs for minutes to tens of minutes. **Pass `--follow` and do not poll.**
The CLI reads the session for you, prints each reply once as it arrives, and
exits when the session settles: 0 when the work is complete, non-zero when it
failed or was cancelled. Looping `qawolf agent get` yourself costs a round trip
per tick and shows you replies you have already seen.

A session can stop and ask a question. With `--follow` in `--agent` or `--json`
mode the CLI prints the question and **exits 0** — a session that asked something
has handed the work back, it has not failed. Answer it, then pick the session
back up:

```bash
qawolf agent send "<your answer>" --session <sessionId>
qawolf agent get <sessionId> --follow
```

In `--agent` or `--json` mode a follow ends with one JSON line holding the whole
session: `sessionId`, `status`, `url` and `replies`. It is the same object a
plain `qawolf agent get` answers with. Read the final `status` from that line;
the exit code alone does not tell a blocked session from a completed one.

`agent send` prints the id of the session it started. Pass that id to every later
`agent get`, or set `QAWOLF_SESSION_ID`.

Every session has a `url`, which the CLI prints when it starts or attaches.
A session opens in whichever workspace the credential is pointed at, which is not
always the one the user has open in the app, so send that `url` when you report
on a session rather than describing where it went.

Expect quiet stretches. QA Wolf reports a session as working and says nothing
more until the AI speaks, so several minutes with no output is the session
working, not the command hanging. `--timeout` bounds the wait; it is 30 minutes
by default.

## Fixing bugs with the team's coding agent

QA Wolf can send each new bug to the team's own cloud coding agent. Two steps
set it up.

1. Save the webhook with `qawolf codingAgent submitWebhook --url <url>`. Pick
   the `--format` from the agent that receives it:
   - `qawolf` is the generic webhook: a signed `fix.requested` JSON for Warp,
     Devin, Factory or the team's own service. A new webhook uses it when
     `--format` is omitted. A saved webhook keeps its format.
   - `cursor-automation` takes the webhook URL of a Cursor automation.
   - `claude-code-routine` takes the Fire URL of a Claude Code scheduled task.

   The two vendor formats need `--trigger-token` on each save. Read the token
   from an environment variable, so it does not stay in the shell history.

2. Create the loop that sends each new bug to the agent:

   ```bash
   qawolf trigger create --name "Fix new bugs" --kind issue \
     --issue-type bug --issue-event created --action-kind startAgent \
     --action-instructions "Fix the bug using /coding-agent. Keep the change small."
   ```

The first save of a `qawolf` webhook, and `rotateWebhookSecret`, return the
signing secret one time. Give it to the user for the service that receives the
webhook. Never write it to a file, a log or a commit, because QA Wolf cannot
show it again. `qawolf codingAgent getWebhook` shows only its last four
characters.

Only a signed-in admin of the workspace's organization can save, test, rotate
or remove the webhook. After a save, `qawolf codingAgent sendWebhookTest`
sends one signed test request and reports how the endpoint answered. It can
run once every 10 seconds.

A loop created with a team API key has no owner, so it stays paused until a
person takes ownership of it in the app. Tell the user to open the loop and
take ownership.

## Uploading an app build: `build upload`

`qawolf build upload <file>` uploads an `.apk`, `.aab`, `.ipa`, a Linux
Electron `.AppImage`, `.deb` or `.rpm`, a Windows `.msi`, or a Mac `.zip` of the `.app`, and creates a build from it in one step. Use it instead of `build requestUpload`, a PUT and
`build create` whenever the file is on this machine. An `.AppImage`'s app ID
is its root `.desktop` file name without `.desktop`: flows name the build by the app ID
the command prints.

Without an environment flag, the build belongs to no environment: only a run
created with it installs it. `--environment-id <id>` or
`--environment-name <name>` puts it on an environment, and that environment's
runs install it from then on. It does not read `QAWOLF_ENVIRONMENT`: pass the
environment on purpose.

If the upload succeeds but creating the build fails, do not upload again.
Finish it with `qawolf build create --build-id <id>` and the same flags.

## Team storage files: the `file` group

Flows read files from team storage at `TEAM_STORAGE_DIR`.
`qawolf file upload <paths...>` uploads files and folders there in one step.
Use it instead of `file requestUpload` and a PUT whenever the files are on this
machine. A file keeps its name. A folder keeps its name and the paths of the
files in it. `--folder <folder>` puts them under that folder; without it they go
to the top of team storage. The same path replaces the stored file.

`qawolf file list` lists the stored files, page by page with `--cursor`.
`qawolf file delete` deletes files by `--file-paths`, or a whole `--folder`. A
delete can't be undone, so confirm with the user first. A folder delete removes
up to 1000 files per call: run it again while `more` is true. Folders QA Wolf
keeps for its own data are hidden, and uploads and deletes there are refused.

## Driving a browser: the `runner` group

The `runner` commands drive a live cloud browser: `launch` one, `screenshot` to
see it, `act` to click and type, `run` a flow on it, `exec` a snippet against its
page, `record` to control video capture, `list-recordings` to read published video
history even after termination, `events` to read its journal (including the `recorder` stream, which turns
your actions into Playwright locators), `keepalive` to hold it open, and
`terminate`
when done. Everything is a plain request to one host, so a shell with an API key
and its own vision model can close the see-and-act loop with no other tooling.

When an action is followed by a look at the result, which in a see-and-act loop
is every action, pass `--screenshot <path>` to `act` (or `-` for stdout) instead
of calling `act` and then `screenshot`. One call performs the action and writes
the screen the runner answers with: half the calls per step, and no delay to
guess at between them.

The full workflow is its own guide: how a runner is billed, the order the
commands go in, the see-and-act loop, `exec`, the recorder, reading history,
staying alive, and an end-to-end example. **Run
`qawolf help ref runner` before driving a runner for the first time.** It prints
that guide and the help of every runner command, for the CLI version you have.
Each command's `--help` carries its own part, so `qawolf runner exec --help`
alone covers `exec`. Without a CLI to run, read
[`references/runner.md`](references/runner.md), the same text, or fetch it:
`https://raw.githubusercontent.com/qawolf/cli/main/skills/qawolf-cli/references/runner.md`.
