# @qawolf/cli

## 2.36.0

### Minor Changes

- 43e708f: Update `@qawolf/api-contracts` to `0.236.0`, adding public API commands for automatic teams (`team configureAutomaticTeams`, `team syncAutomaticTeams`), member identity management (`member`), and issue reopen and assignee fields.

## 2.35.3

### Patch Changes

- 62f26ed: QA Wolf Code Review now requests GitHub team reviewers through the QA Wolf backend so team requests succeed when QA Wolf Code is installed, without exposing an organization-wide `members: read` token to workflow runs.
- b03307b: QA Wolf Code Review now selects calibrated prompt rules based on the configured model. Claude models use recall-preserving rules with root-cause deduplication, Astra uses serious-harm OpenAI rules, and Sol and other models keep the precision-focused universal prompt.

## 2.35.2

### Patch Changes

- 7520c6f: QA Wolf Code Review now asks a reviewer only once its own suggestions are settled, and it notices by itself when you resolve their threads. This needs the review workflow of this version, and a QA Wolf app that receives review thread events. Without them, it asks the reviewer right away, as before.

## 2.35.1

### Patch Changes

- 9e4b3ed: QA Wolf Code Review picks the lane from what a pull request changes. A bug it finds, or one that is fixed since, no longer keeps a pull request in the Slow lane. When your review skill says that everything else is Fast, only your own rules make a pull request Slow, next to the files that always do.
- 413435d: QA Wolf Code Review reduces noisy suggestions without dropping real bugs. It keeps valid external inputs, concurrent requests, and halfway failures, gates rare edge cases by serious harm, checks sibling repo uses before flagging external APIs, avoids inventing findings from rule files alone, and merges findings that share the same root cause.

## 2.35.0

### Minor Changes

- f919f5d: QA Wolf Code Review now says when the agent's key is the problem. The summary tells you that the secret, such as `OPENAI_API_KEY`, is missing or that its key was refused. Before, it only said that the review left no result. When GitHub refuses a request, the log also has GitHub's full reason. To get this in a workflow that you already have, run `qawolf review init` again. If you edited that workflow, `init` doesn't change it. Delete the file, run `init` with the options you used before, such as `--environment`, and add your edits again. The label `review lesson` now has a description.

## 2.34.0

### Minor Changes

- dcdf1da: Comment `@qawolf review again` on a pull request to start a new QA Wolf Code Review of all its changes. The bot answers right away and says where the result goes, or why there is no new review, such as on a closed pull request. Only people who can push to the repository can ask. Run `qawolf review init` again to add it to a workflow that you already have. `init` leaves a workflow that you edited as it is, so delete that file first, run `init` with the options you used before, such as `--environment <name>`, and put your edits back after.
- e50b725: The summary of QA Wolf Code Review now says when it found no bugs, and in how many changed files. It also lists the approval rules it checked, with a link to each rule and what in the change does or doesn't match it. When one of those rules asks for a person, the pull request is always in the Slow lane.
- 51f95bb: QA Wolf Code Review finds more bugs. It now lists every problem that it sees in a change first, and only then checks each one, so it no longer drops a real bug halfway through reading. It leaves a problem out only when it read the line that prevents it. A review with Claude also starts smaller, because it loads only the tools it uses. It also compares places that do the same job, and it reports a build or a test that the change breaks.
- cc9d7e7: QA Wolf Code Review can tell people about a change without asking them to approve it. Add a **Notify** list to the review skill, with a path and the people or teams who want to hear about it, such as `/db/`: `@acme/data`. When a pull request changes a file there, the summary mentions them.
- 8908b3c: QA Wolf Code Review reports rare bugs too. A bug that needs something unusual to happen first is no longer left out as a nitpick: the comment says what it needs and that the chance is low. A bug with a catastrophic result, such as lost data, is a blocking finding even when it is rare. Nitpicks are only about how the code reads, such as style and naming.

### Patch Changes

- df545b8: The help of `qawolf attempt inspect` and the README now say that `--network`, `--request`, `--failed` and the time filters read the network log of an Android attempt too, as they do for iOS.

## 2.33.0

### Minor Changes

- a14c4e1: QA Wolf Code Review approves Fast lane pull requests as the QA Wolf Code app, where that app is installed with write access to code. The repository no longer has to let every GitHub Actions workflow approve. Without the app it approves as `github-actions`, as before. A workflow with `--no-approve` still never approves, and its reviews no longer say that no reviewer is needed.

## 2.32.1

### Patch Changes

- e6b6486: QA Wolf Code Review looks for where a problem really comes up in the repository before it posts it, and leaves out a problem that only might. It no longer comments on a few database calls too many whose cost nobody would notice.

## 2.32.0

### Minor Changes

- 391b5e2: Set `auto-fix` to `off` in the review skill, and QA Wolf Code Review fixes a finding only when someone asks for it. Update the version in your review workflow first, because an older one reads `off` as `fast`.

### Patch Changes

- 7338806: QA Wolf Code Review no longer asks for more or better tests only because a file such as `AGENTS.md` mentions them. With `comments` set to `bugs`, a line about tests under **Check** in the review skill brings those comments back.

## 2.31.0

### Minor Changes

- 1340356: QA Wolf Code Review leaves fewer comments. It reports real bugs, big or small, and leaves out nitpicks. A push that only fixes findings gets those fixes checked, and a new comment only when a fix broke something. Set `comments` in the review skill to `blocking` for only what has to be fixed before the merge, or to `all` for nitpicks too.

## 2.30.0

### Minor Changes

- b4b4e8e: `qawolf review` reads what other people and review tools already said on the pull request, and no longer posts the same problem again. When it finds the same blocking problem, it says so once in their thread, and its check stays red until the problem is fixed or answered. For a suggestion it only adds a 👍. It also stays silent on a reply that needs no answer, such as "thanks", and it knows its own open findings again after its summary was deleted.
- 827b97c: `qawolf review` can leave pull requests alone. Name who opens them in `skip` at the top of the review skill, such as `renovate[bot]`, or `release-bot:release/*` for only those branches. They get a skipped check, which a required check accepts. `qawolf review init` fills in the bot that opens your Changesets or Release Please pull requests. It also takes `--reasoning`, and `--environment` for a key that is in a GitHub environment, and it names the QA Wolf app that you really have. In a terminal, `init` asks about each step that is left on GitHub and does the ones you say yes to: the key, "Allow auto-merge", the environment and, once the setup is merged, the required check. For an agent, `--finish` does them after your yes, except the key. The review leaves out two more kinds of comments: a harmless difference that lasts only while a deploy runs, and work whose cost nobody would notice.

### Patch Changes

- d64624c: After a pull request gets another base branch, `qawolf review` puts its check back to "in progress" until the review against the new branch is done. Before, the old result still counted for a few minutes. This works with `--no-approve` too. Run `qawolf review init` again to get it.
- 46643e5: When a push or a reply tries to settle a blocking finding and it is still open, `qawolf review` now says why in the thread, and opens the thread again if it was resolved. Before, only the summary listed it as open.
- 581f369: `qawolf review` can now suggest a new review rule when it posts as the QA Wolf app. The job that runs after a merge failed with "Resource not accessible by integration".
- d6fce9e: `qawolf review` waits and tries again when GitHub asks it to slow down, so a review is no longer lost to a temporary limit. If the limit lasts too long, the error says to run the job again and no longer points at permissions.

## 2.29.3

### Patch Changes

- 3c2938e: QA Wolf Code Review costs less while a blocking finding is open. Each push first gets a short check of the open findings. When the last blocking finding is settled, the review looks at everything that is new, and it passes only after that.
- d80c70e: QA Wolf Code Review no longer argues when an author agrees with a blocking finding but doesn’t fix it in that pull request. A person decides instead: the review asks them, quotes what the author said, and never approves or merges the pull request itself. Its check is then neutral, also when the author keeps disagreeing with a finding.

## 2.29.2

### Patch Changes

- 43b3838: QA Wolf Code Review costs less on a pull request with many pushes. A push that only brings in the base branch keeps the last result without starting your agent. A small push gets a shorter second look, and an answer to a reply reads only what it needs.

## 2.29.1

### Patch Changes

- 63058c4: QA Wolf Code Review no longer blocks a pull request on files it doesn't change any more, for example after its base branch changed. A pull request that moves to another base branch and back also gets a new review. In the merge queue, only a result for the current base branch counts, and a missing review starts by itself.
- 1e41913: QA Wolf Code Review no longer repeats itself on a pull request. After the first review, each push gets a review of only what it changed, also when it is a large one or brings in the base branch. Findings that someone already fixed or answered don't come back in other words.

## 2.29.0

### Minor Changes

- 211aa31: QA Wolf Code Review now posts as QA Wolf Code in a repository that gave QA Wolf code access, and as QA Wolf in one that installed only that app. Its check says which pull request and which change it is for, so two pull requests at the same commit keep their own results.

### Patch Changes

- 1597293: QA Wolf Code Review now reviews a pull request again after its base branch changes, and takes back its own approval first. Run `qawolf review init` again to update the workflow.

## 2.28.0

### Minor Changes

- 62e6097: QA Wolf Code Review reads its agent, model and reasoning from the top of the review skill, so a repository changes them in one line. Fast pull requests now merge by themselves once every required check passes. Set `auto-merge` to `all` or `off` in the review skill to change that.

## 2.27.0

### Minor Changes

- ab2fa15: Add `qawolf review init`, which sets up QA Wolf Code Review in one pull request, and the `setup-code-review` skill.

## 2.26.0

### Minor Changes

- d953338: `qawolf build upload` now uploads a Linux Electron `.AppImage`. Its app ID is the file name of the root `.desktop` file inside it, without `.desktop`.
- 4a64195: Adds `--no-is-paused`, `--no-action-investigate-failures` and `--clear-action-skills` to `qawolf loop update` and `qawolf trigger update`, `--no-skip-drafts` to `qawolf loop update` and `loop create`, and `--no-action-investigate-failures` to `qawolf loop create` and `trigger create`. An update can now resume a paused loop, stop failure investigation, remove a smart smoke action's skills, or include draft pull requests. When an update asks to resume and the loop stays paused because no person owns its AI, the command now fails and points to `qawolf loop takeOwnership`.

## 2.25.0

### Minor Changes

- 7ffc114: Adds `qawolf team update --no-is-default` and `--clear-label-ids`, `--clear-environment-labels-label-ids` and `--clear-labels` on `qawolf issueTracker chooseLinearNewIssueDefaults` and `chooseJiraNewIssueDefaults`, so a saved default team or label list can be removed. Adds `qawolf flows list --remote --team <teamId>` to list a team's flows; the JSON output now shows the team that owns each flow.
- a08ae5d: Adds `qawolf file upload <paths...> [--folder <folder>]`, which uploads files and folders into team storage in one step. A folder keeps its name and the paths of its files. Updates `@qawolf/api-contracts` to 0.218.0, which adds the generated `qawolf file list` and `qawolf file delete`.

  The same update removes `qawolf suggestion find`, `suggestion get`, `suggestion decide`, `promotion askQuestion` and `promotion reportDecision`, which the QA Wolf API no longer serves.

### Patch Changes

- 56d374b: `qawolf flows pull` now lists team storage with the public `file.list` and downloads 4 files at a time, signing each with `file.requestDownload` just before it starts. A file whose size and upload time are unchanged is reused without a download, also from a pull by an earlier version. The pull no longer copies QA Wolf's own folders `_ai_`, `_recordingEdits_`, `_sessionRunArtifacts_`, `feature-map` and `loops`, and skips files whose names hold control characters.

## 2.24.0

### Minor Changes

- 03bbb22: `qawolf agent send` no longer writes `.qawolf/agent.json`. `qawolf agent get` now needs a session: pass its ID, or set `QAWOLF_SESSION_ID`. Before, a bare `agent get` read the last session started from the directory, which was the wrong one when several were running.

## 2.23.0

### Minor Changes

- 6824f52: `qawolf build upload` takes `--app-id` to name a Windows `.msi` build, whose app ID is otherwise its ProductName, such as "Figma (Machine - MSI)". Flows start it with `launch({ app: { id } })`. It needs `@qawolf/api-contracts` 0.157.0.
- a7bef21: `qawolf build upload` uploads a Mac app build, a `.zip` of the `.app`, such as electron-builder's `-mac.zip`. It needs `@qawolf/api-contracts` with the `mac` platform.
- cacdb29: Local runs use `@qawolf/flows` 0.5.0, `@qawolf/flow-targets` 2.2.0, `@qawolf/testkit` 2.0.1 and Playwright 1.64.1, the versions QA Wolf runs flows with. `qawolf init` writes `@qawolf/flows` 0.5.0, so flows that import `@qawolf/flows/desktop` or list several targets type-check locally. `qawolf flows run` still runs only web and Android flows with one target: it now warns "Target list flow skipped" for a flow with a target list instead of skipping it without a word.

### Patch Changes

- 5e74c4c: `qawolf runner exec` now adds a hint to `The snippet threw: Error: inputValidationError.` when the runner's history shows no flow run since it launched or relaunched: a runner in that state answers this way when it cannot start the snippet's run, and running a flow with `qawolf runner run` clears it.
- 512feb5: `runner act keypress --keys` accepts Playwright-style chords such as `Control+A`, pressing them as the same keys as `--keys Control A`, instead of sending the chord as one key the runner refuses.
- 6aa1196: The `qawolf runner exec` help now says that with `--file`, on a runner that supports it, a name the snippet uses without importing it resolves to what that file imports, in its import order, the way it would in lines selected from that file. Where two sent files export the same name, importing the one meant works on every runner.
- 2ac5709: `qawolf flows pull` now skips `_runnerRecordings_/` and `_mediaEdits_/` in team storage by default. This avoids downloading large recordings and edited media on each new machine.

## 2.22.0

### Minor Changes

- 435163a: `qawolf attempt investigate` and `qawolf attempt inspect` now read an attempt's evidence from QA Wolf's `attempt.investigate` and `attempt.inspect` API instead of downloading the whole trace and parsing it on your machine, so they print exactly what the QA Wolf MCP tools return.
  - `attempt inspect --screenshot` prints the saved image's real pixel `width` and `height` and the page size under `viewport`. Before, it printed the page size as the image size, so an 800x450 trace frame read as 1280x720 and boxes drawn from that size landed too high. A snapshot's `nearestScreenshot` reports the page size under `viewport` too.
  - `attempt investigate --json` keeps every field it printed before, including `retryContext`, `flowStatus`, `runStatus`, `artifactStatus`, and the attempt's timestamps, which it now reads with `attempt.get` alongside the evidence. A manual attempt now also prints `failures`.
  - Flag mistakes are reported with the API's own wording, such as "method does not apply to console".

### Patch Changes

- bd41f4d: `qawolf runner exec` now sends the project files a snippet imports, and everything they import, with or without `--file`. Before, only the `--file` file and its imports were sent, so a snippet doing `await import("./lib/pages.ts")` asked the runner for a file it was never given. A snippet import that matches no project file now stops exec before anything is sent, naming the import, instead of the runner's `Cannot find module` under a path the caller never wrote. The help now says `--file` sends that file and what it imports, rather than running the snippet in that file's scope, and that snippet imports resolve from `src/`.

## 2.21.0

### Minor Changes

- bebb1ef: `qawolf environment setVariable --secret` saves a variable as a write-only secret.

### Patch Changes

- cb99074: `qawolf --json flows list --remote` includes each flow's `readiness` (`draft` or `active`), and the table `flows list --remote` prints (including with `--agent`) gains a `readiness` column whenever the listing has a draft.
- 6839b56: Commands that take `--wait-seconds`, such as `qawolf run get` and `qawolf activity wait`, wait out the hold the platform grants, up to 45 seconds, instead of timing out after 15.
- ab14453: `qawolf runner record start` on a mobile, Windows, or Mac runner whose device is not yet claimed now points to `qawolf runner run` instead of running code, since a snippet cannot claim the device.

## 2.20.3

### Patch Changes

- f04f337: Update `tar` to 8.0.5 to fix CVE-2026-140242, CVE-2026-140244, CVE-2026-140245, CVE-2026-140246 and CVE-2026-140247. `qawolf flows pull` now reads bundles with the tar 8 entry reader.

## 2.20.2

### Patch Changes

- 4540af2: `qawolf runner run --env-file` accepts unquoted values such as `FOO=bar`.

## 2.20.1

### Patch Changes

- d530593: The skill no longer names the QA Wolf relay for the generic coding agent webhook, because QA Wolf dropped the relay.

## 2.20.0

### Minor Changes

- 45cb43c: Upgrade `@qawolf/api-contracts` to `0.154.0`.
  - `qawolf codingAgent submitWebhook`, `getWebhook`, `sendWebhookTest`, `rotateWebhookSecret` and `removeWebhook` manage the webhook that sends each fix to the team's own cloud coding agent. It can be a generic webhook, a Cursor automation or a Claude Code scheduled task.
  - `qawolf trigger create` and `qawolf trigger update` take `--kind issue`, so a loop starts when a bug, a blocker or a coverage request changes.
  - `qawolf codingAgent submitWebhook --help` and `qawolf trigger create --help` show examples, and the skill explains how to set up the webhook and the "Fix new bugs" loop.

## 2.19.0

### Minor Changes

- dc773cc: Removes `qawolf slack post`, which was not meant to ship in the public CLI. Running it now reports an unknown command.

## 2.18.0

### Minor Changes

- 8304759: `qawolf slack post --channel <id> --text <text> [--thread <ts>]` posts a message, or a reply in a thread, in one of the workspace's own Slack channels as the QA Wolf agent. Only a QA Wolf session that a loop started can post. It prints the message's link, and when QA Wolf refuses the post it says why and exits non-zero.

## 2.17.0

### Minor Changes

- d4ebd96: `qawolf attempt inspect --network` and `--request <id>` read the device network log of an iOS attempt: request IDs are the log's cursors and times are epoch milliseconds. `--network --failed` returns only failed requests, for a trace too. When the log cannot be read, the `unavailable` answer has its `networkLogStatus`, such as `pending` for 2 minutes after the attempt ends.
- 63fa056: `qawolf attempt investigate` lists the failed requests of an iOS attempt. An iOS attempt has no trace, so `networkErrors` now comes from the device network log (`networkLogsUrl`). Each request has a `failureReason`: `http-error`, `connection-failed`, `canceled` or `interrupted`. A normal close of a tunnel QA Wolf did not read is not a failure. App cancels fill only the places other failures leave. For 2 minutes after the attempt ends, a missing log shows as `pending`, and a log that was not read sets `coverage.incomplete`.
- 582737b: Upgrade `@qawolf/api-contracts` to `0.147.0`.
  - `qawolf runner run --target <preset>` runs one target of a flow file that lists several, such as a second Mac version.
  - `qawolf flows list` shows one row per target of such a file, as `--remote` does.
  - `qawolf slack post` posts a message, or a thread reply, in one of the workspace's own Slack channels. Only a QA Wolf session that a loop started can call it.
  - `qawolf usage breakdown` documents `qaWolfStaff`, the staff totals that QA Wolf staff see.
  - `qawolf issue retryFix` documents that the extra try lands on a new branch.
  - `qawolf issue markFixReadyForReview` documents that QA Wolf opens its own fix pull request ready for review.

## 2.16.0

### Minor Changes

- dce7d15: `qawolf run create --no-investigate-failures` creates a run that QA Wolf does not investigate automatically. Leaving it out keeps the workspace's policy, as before.

## 2.15.0

### Minor Changes

- 049c1c1: Upgrade `@qawolf/api-contracts` to `0.144.0`.
  - `qawolf trigger runNow` fires a trigger once by hand, and `qawolf trigger listFirings` lists when it fired and what each firing started.
  - `qawolf trigger create --is-paused` and `qawolf trigger update --is-paused` check that the server reports the trigger paused. A server that does not support `isPaused` yet ignores it and leaves the trigger running, so the CLI pauses it with `qawolf trigger pause` and exits with an error that says so. When that pause fails, the error says the trigger is live and how to pause it.
  - A command the server does not serve yet, such as `qawolf trigger runNow` against an older server, says that the server does not support it yet instead of reporting a missing record.

## 2.14.0

### Minor Changes

- ebee319: Upgrade `@qawolf/api-contracts` to `0.142.0`.
  - `qawolf issue requestFix` hands a bug report to the team's own coding agent, which fixes it in the team's CI. A QA Wolf session that a loop started calls it when the loop's instructions use `/coding-agent`.
  - `qawolf issue markFixReadyForReview` marks the draft pull request of a bug's fix ready for review.
  - `qawolf issue retryFix` asks the team's coding agent for one more try at a bug that the check of its fix still shows.
  - `qawolf trigger create` and `qawolf trigger update` take `--description` and `--is-paused`, and a trigger's action can start a QA Wolf session with instructions.
  - `run get` documents `flows[].attempts[].networkLogsUrl`, the signed URL of an attempt's iOS network log.

- decb786: Upgrade `@qawolf/api-contracts` to `0.140.0`.
  - `qawolf build upload` uploads Linux Electron builds, `.deb` and `.rpm` files, for workspaces with desktop builds turned on.
  - `qawolf codeHostIntegration findForRepository` checks whether QA Wolf can read a repository through the workspace's code host integrations.
  - `qawolf usage breakdown` shows where credits went over a range of UTC days, grouped by time, workspace, environment, platform, source, trigger or user.

## 2.13.1

### Patch Changes

- 59b0f11: `qawolf attempt investigate` and `qawolf attempt inspect` read screenshots, snapshots, and response bodies from traces recorded by Playwright 1.64 and later again. Before, they found none of them in those traces, so `--screenshot` and `--snapshot` answered not found and `--request` reported no body.

## 2.13.0

### Minor Changes

- ae293c5: Upgrade `@qawolf/api-contracts` to `0.135.0`.
  - `qawolf promotion askQuestion` asks a person about a conflicting path that QA Wolf left for a person: a question about the app, both versions as plain steps with how each ran, the possible answers and QA Wolf's pick.
  - `qawolf promotion answerQuestions` answers every question of a promotion's current conflict at once and hands the promotion back to QA Wolf, which updates the flows the way they were answered and promotes them.
  - `qawolf promotion get` returns the promotion's questions and their answers, and a needs-person decision names the question asked about it.
  - `qawolf promotion reportDecision` records a needs-person decision with no runs when the workspace runs no versions but has promotion questions on.

## 2.12.0

### Minor Changes

- ef1a018: Upgrade `@qawolf/api-contracts` to `0.134.0`.
  - `qawolf run get` lists the failed prerequisites of a skipped flow in `failure.blockedBy`.
  - `qawolf run get` shows where QA Wolf sent run alerts in `runAlertNotifications`.
  - `qawolf issue listComments` accepts comments from Slack users outside the QA Wolf workspace.

## 2.11.0

### Minor Changes

- fee3cbc: `qawolf suggestion find`, `qawolf suggestion get` and `qawolf suggestion decide` are new. They list, read and decide the coverage QA Wolf suggests after exploring an environment: flows it wrote for missing coverage and potential bugs it found. `suggestion find --state waiting` lists the ones that need a decision.

  `qawolf issue decideSuggestion` has been removed. Find the suggestion with `qawolf suggestion find` (each suggestion carries the `issueId` of the bug report or coverage request behind it), then run `qawolf suggestion decide --suggestion-id <id> --decision <decision>` with the same `--decision` and `--skip-reason` values as before.

  Upgrades `@qawolf/api-contracts` to `0.132.0`, which also changes these commands. `qawolf promotion reportDecision` is new: it records how one conflicting path of a conflicted promotion was settled by running its versions, or why it is left for a person. `qawolf promotion get` and `qawolf promotion find` return those decisions and, while a conflict waits on a person, why. `qawolf run create --resolution-run-mode` takes `choose-version`, to run one version of an undecided path. `qawolf environment find` returns each environment's flow and test counts when available. `qawolf runner events` reads the new `network` stream.

## 2.10.0

### Minor Changes

- a320c5f: `qawolf trigger create` and `qawolf trigger update` take `--window-start-time` and `--window-end-time`, so an hourly schedule runs only between two times of day, such as every hour from 09:30 to 18:00. Every run keeps the start's minute, and `--every` counts from the start. `--every` on an hourly schedule now takes 1 to 12. `qawolf trigger get` and `qawolf trigger find` return the window.

  Upgrades `@qawolf/api-contracts` to `0.130.0`, which also changes these commands. `qawolf narratedRecording get` is new: it reads a narrated recording's voiced video, its export status and, once ready, links to the mp4 and its subtitles. `qawolf run create` takes `--resolution-run-mode`, required when `--ai-task-id` names a promotion conflict resolution task. `qawolf runner act scroll` and `qawolf runner actions` accept a scroll with no delta, as a scroll of 0 both ways.

## 2.9.0

### Minor Changes

- 1d6ba18: `qawolf run diagnose` takes `--failures`, which diagnoses an attempt's failures one by one. When one attempt failed on several checks, such as `expect.soft()` checks, each failure can go to its own bug report or blocker: pass it as `<attemptId>:<position>`. `qawolf attempt get` now lists an attempt's failures in `failures`, each with its `position`, soft failures first and the failure that stopped the flow last. `--flow-ids` is now optional, and the command needs `--failures` or `--flow-ids`. With `--flow-ids`, a flow whose attempt failed on several checks is refused with `several-failures`.

  Upgrades `@qawolf/api-contracts` to `0.129.0`, which also changes these commands. `qawolf deployment reportStatus` takes `--changes <json>`, the pull requests, commits and release notes that the deployment ships, so a trigger where QA Wolf chooses the flows works without a pull request. `qawolf issue create --type coverageRequest` takes `--file-paths`, and `qawolf issue attachFiles` also adds files to a coverage request. `qawolf issue get` lists the newest failures diagnosed to the issue in `recentFailures`. `qawolf investigation get` reports the flows the investigation must still finish in `completion`, and whether a person stopped it in `isStopped`. Its fixed findings give `notABugReason`, why the AI decided on its own that the fix hides no bug. `qawolf activity wait` marks a run whose failed flow has no diagnosis with `needsReview`. `qawolf promotion get` gives the session of the AI that resolves the promotion in `aiTaskSessionId`. `qawolf build requestUpload` and `qawolf build upload` take files up to the workspace's limit, 1 GB by default, and `qawolf build upload` now gives the upload an hour to finish instead of 30 minutes.

### Patch Changes

- d345994: Update zod to 4.6.7, which fixes a security issue in zod (CVE-2023-54404). Commands and flags work as before.

## 2.8.1

### Patch Changes

- 46ce85b: `agent get --follow` and `agent send --follow` now wait on the QA Wolf API for news instead of asking again every few seconds: one session waits with a held `agent.get` from where the last read ended, and `--sessions` waits on every session in one held `activity.wait`. `runner events --follow` and `runner run --follow` read every second while entries arrive and slow down to every five seconds while nothing does. `--sessions` now takes at most 50 session ids.
- 620f38b: Generated commands can now take a top-level input that holds objects and can't be split into flags as one `--<name> <json>` flag, instead of failing to build. The flag also takes `@<path>` to read the JSON from a file, or `-` to read it from stdin. The value is checked against the command's input before anything is sent. No command has such an input with `@qawolf/api-contracts` 0.116.0, so no command's flags change in this release.
- c2a6262: `npm install @qawolf/cli` and `npx @qawolf/cli` finish again instead of running forever at full CPU. The CLI no longer installs `@qawolf/flows`, `@qawolf/testkit` and Playwright next to itself; it already installed its own copies before each run.
- b81035a: When nothing was sent because the connection to the QA Wolf API never opened, the CLI now retries the request, including actions like `runner act`.

## 2.8.0

### Minor Changes

- Upgrades `@qawolf/api-contracts` to `0.116.0`.

  `qawolf runner run` and `qawolf agent send` take `--builds <ids...>`, the builds from `qawolf build create` that the run or the session installs over the environment's builds of the same app and platform. Put the flow file or the message before `--builds`, which takes every word after it.

- fd84753: Adds `qawolf build upload <file>`. It uploads an `.apk`, `.aab` or `.ipa` and creates a build from it in one step: it requests an upload URL, PUTs the file, then calls `build create`. `--environment-id` or `--environment-name` puts the build on an environment, so that environment's runs install it. `--branch` and `--commit-sha` record where it came from.

## 2.7.0

### Minor Changes

- 558ab39: Add `qawolf investigation question answer`, which answers the questions the QA Wolf AI investigating a failed run is waiting on, as the signed-in person. The update to `@qawolf/api-contracts` 0.114.0 also adds `qawolf activity wait`, `qawolf issue comment` and `qawolf issue listComments`.

## 2.6.0

### Minor Changes

- ca7ed3e: Upgrades `@qawolf/api-contracts` to `0.107.0`.

  `qawolf issue create --type bug` takes `--file-paths` to attach the files a bug was reproduced with, and `qawolf issue attachFiles` adds files to a bug report that is already filed. QA Wolf keeps a copy of each file as it was when attached, so later changes to the original do not change the report.

  This version also adds `qawolf build requestDownload`, and `qawolf run get` reports the app builds and site versions each run's attempts saw.

## 2.5.0

### Minor Changes

- 43c6512: `qawolf runner run` can add variables on top of a QA Wolf environment for one run. `--env-var NAME=VALUE` (alias `--var`, repeatable) adds one variable, and `--env-id` with `--env-file` puts the file's variables on top of the environment's. The QA Wolf environment itself is not changed. Needs the QA Wolf platform release that lets `runner.runFlow` take both an environment and variables; until then QA Wolf refuses a run that sends both.

## 2.4.0

### Minor Changes

- 96d9c2f: Add `qawolf investigation question find`, which lists the open questions the QA Wolf AI is waiting for a person to answer across a workspace's investigations.

## 2.3.0

### Minor Changes

- af37e87: Every `qawolf runner` command takes `--workspace-id <id>`, which works in that workspace for the one command without saving it. Until now the only way to choose a runner's workspace was `qawolf auth switch`, which saves the choice for every session on the machine, so one session switching moved every other session's next runner command to the new workspace. Without the flag, runner commands still use the saved workspace. The flag also gives an organization or user API key, which saves no workspace, one to work in.

### Patch Changes

- 29a062b: When a command that changes something, such as `runner act`, fails because its request could not be sent at all (a DNS failure, a refused connection, or a connect timeout on Node), it now says nothing was sent, so that request did not take effect, instead of warning that the action may have happened.

## 2.2.2

### Patch Changes

- e58bf3f: `qawolf runner act scroll` now scrolls 0 in the direction you leave out, so `--scroll-y 600` alone works, and `act --help` shows a scroll example.
- 68c9b65: Reduce the default `attempt investigate` output by shortening console and page excerpts, bounding execution errors, and keeping detailed action logs on the failed or last completed action. Evidence IDs remain available for deeper inspection with `attempt inspect`.
- 46cd7a3: `runner record` now describes recording on browser, mobile, Windows, and Mac runners. On a device runner, `screen-not-ready` explains that a run must claim the device before a recording can start.

## 2.2.1

### Patch Changes

- 9a06689: When a firewall in front of the QA Wolf API blocks a command's request with HTTP 403, the error no longer tells you to check your API key; it says the request was blocked before it reached the API.
- 3610557: The runner help says a playwright runner has a screen as soon as it launches, that `actions` launches a runner too, that exit code 7 means billing refused the request, and that launching a running id with a different `--name` attaches to it.
- ab84d52: Keep the runner named by `QAWOLF_RUNNER_ID` in `qawolf runner list --here`, so a harness that was handed a runner sees it there.

## 2.2.0

### Minor Changes

- 5e750e7: Upgrades `@qawolf/api-contracts` to `0.98.0`.

  `qawolf run get` gives each finished attempt a `url`, the page in the app that opens that flow at that attempt. Link it to show one flow's failure, because the run's `url` opens a different flow. `qawolf agent get` replies carry an `id`.

### Patch Changes

- de1fcca: Upgrades `@qawolf/api-contracts` to `0.98.1`.

  `qawolf environment get --help` calls an environment's status its release readiness status, in place of its standing run health.

- 983a4e2: `runner act click` clicks with the left button when `--button` is left out, instead of refusing the click.

## 2.1.0

### Minor Changes

- b5521f5: `qawolf auth login` now sets up Git to use your QA Wolf sign-in, so `git clone`, `git fetch` and `git push` work with a workspace's QA Wolf Git URL and do not ask for a password. Login adds an empty `credential.<host>.helper` entry and then the CLI entry to your global Git config, so Git asks only the CLI for the QA Wolf host. Login prints the file and the lines it added, and changes no other Git setting. `qawolf auth logout` removes those entries, also when no credential is stored. Git setup is skipped when the CLI runs through `npx` or `bunx`. With a team API key, login skips Git setup and removes those entries, because Git needs a browser sign-in or a user API key.

## 2.0.0

### Major Changes

- 353ecfa: Breaking: the CLI requires Node 24.14.1 or newer (it was 20.19.0). Pin `@qawolf/flow-targets` 2.0.0 and `@qawolf/flows` 0.3.0. Local runs now accept the renamed execution targets, for example `Android - Google Pixel 9 (Android 16 | Emulator)`, `Android - Any Phone (Latest | Emulator)` and `iOS - Any iPhone (Latest)`. The old names keep working, and `qawolf init` writes `@qawolf/flows` 0.3.0. `Any Phone` and `Any Tablet` targets run on the `pixel_9` and `pixel_tablet` AVDs. Physical-phone targets (`Android - Samsung Galaxy A17/A37 (Android 16)`) are skipped with a warning, like iOS targets. API 37 targets install the `android-37.0` system image.

## 1.43.1

### Patch Changes

- 823e6ce: Allow attempt investigation and inspection to read trace ZIPs up to 75 MiB while keeping the two-minute download timeout.

## 1.43.0

### Minor Changes

- d83833a: Follow several agent sessions in one process with `agent get --sessions <ids...> --follow`. Return the first completion, failure, cancellation or question.

## 1.42.0

### Minor Changes

- bfc73f7: Add the promotion commands. `qawolf promotion resolve` submits the resolution of a conflicted environment promotion, and `qawolf environment promote` and `qawolf environment terminate` settle a preview environment when its pull request closes.

## 1.41.0

### Minor Changes

- daee0fd: `qawolf attempt investigate --attempt-id <id>` summarizes a finished run attempt's trace and execution log, and `qawolf attempt inspect --attempt-id <id>` reads one action, request, snapshot, screenshot, console window or log record from them.

  Pins `@qawolf/api-contracts` 0.83.0. That removes `qawolf run getAttemptArtifacts`; use `qawolf attempt get --attempt-id <id>` for an attempt's signed artifact links. It also adds `qawolf environment discard`, `qawolf environment promote`, `qawolf promotion find` and `qawolf promotion get`.

## 1.40.0

### Minor Changes

- cc5b447: Add `qawolf help ref [command...]` (alias `reference`): prints the full help of a command and of every command under it as Markdown, e.g. `qawolf help ref runner` for every runner command in one read. `qawolf help <command>` works as before.
- e18d76c: The runner guide now ships inside the CLI. Each `qawolf runner` command's `--help` carries what used to be its section of `references/runner.md`, `qawolf help ref runner` prints the whole guide for the installed version, and `references/runner.md` is generated from it. The guide also covers mobile `runner actions` sequences: on mobile, send `tap` and `swipe`, never `click` or `drag`.

### Patch Changes

- a68f95d: The runner guide says `qawolf runner inspect variable` works on a mobile runner too; only `element-html` and `page-html` are browser-only.

## 1.39.0

### Minor Changes

- 02bc353: `qawolf runner actions` takes the same actions as `qawolf runner act`, including the mobile `tap`, `swipe` and `fill`. A browser runner refuses a mobile action in a sequence with `action-not-supported-on-browser`; with `--continue-on-failure` the rest of the sequence still runs. Pins `@qawolf/api-contracts` 0.81.0.

## 1.38.0

### Minor Changes

- eb7fc1e: Upgrades `@qawolf/api-contracts` to `0.77.0`.

  `qawolf run listScreenshotComparisons --run-id <id>` lists the screenshot comparisons that failed a run's flows. Each comparison has signed URLs for the expected, actual and diff images, and smaller JPEG previews. `qawolf run acceptScreenshotBaseline` makes the new screenshot of a failed comparison the baseline. `qawolf run restoreScreenshotBaseline` puts back the baseline that an accepted comparison replaced. `qawolf run optOutOfInvestigation` marks failed flows of a run as "do not investigate". `qawolf issue removeFlows` can now remove bug and maintenance report reproductions, and takes `--environment-id` (or `QAWOLF_ENVIRONMENT`) for them. `qawolf run get` shows when a failure was opted out of investigation.

## 1.37.0

### Minor Changes

- 3aa966d: Upgrades `@qawolf/api-contracts` to `0.74.0`.

  `qawolf run getAttemptArtifacts --attempt-id <id>` reads metadata and signed artifact URLs for a finished run attempt. `qawolf run find` includes failed-attempt discovery metadata. `qawolf run get` includes attempt IDs and reports when a run was superseded by a newer run.

## 1.36.0

### Minor Changes

- f4ea8de: `qawolf runner act` has mobile actions of its own: `tap` (at `--x`/`--y` or on a `--selector`), `swipe` (`--from x,y --to x,y`, optional `--duration-ms`), and `fill` (replaces the value of the `--selector` field with `--text`). `click` and `drag` still tap and swipe on a mobile runner, but are deprecated there. A browser runner refuses the mobile actions with `action-not-supported-on-browser`. Pins `@qawolf/api-contracts` 0.73.0.

## 1.35.0

### Minor Changes

- fcb70a7: `qawolf investigation get --run-id <id>` reads what the QA Wolf AI concluded about a run's failures, one finding per cause with any question waiting for a person. Pins `@qawolf/api-contracts` 0.70.0.
- 5c6f329: `qawolf run get` takes `--flow-statuses` to return only the flows with those statuses, so a run of hundreds of flows can be read with just its failed ones. The run-results guidance starts an investigation with that filtered read. Pins `@qawolf/api-contracts` 0.68.0.

## 1.34.0

### Minor Changes

- 231e3e3: Add runner video recording controls: start, stop by recording id, status, and automatic recording settings. Read paginated recording history and video links after a runner terminates. Expose record and listRecordings through the runner SDK.

## 1.33.0

### Minor Changes

- db19228: `qawolf agent send` forwards `QAWOLF_CHAT_SESSION_ID` as `parentSessionId` when it starts a new session, so QA Wolf lists the new session under the one that started it. Pins `@qawolf/api-contracts` 0.64.0.

  The upgrade also brings `qawolf run triage`, generated from the public API.

- ee2fcca: Add `qawolf runner actions`, which performs a sequence of up to ten browser actions on a runner in one request. The answer says what happened to each action, where the sequence stopped and why, and saves a screenshot after the last action or after every action when asked.

  The `@qawolf/api-contracts` upgrade this ships with also brings four new command groups generated from the public API — `qawolf codeHostIntegration` (`find`, `listRepositories`), `qawolf deployment` (`find`, `listTriggerEvaluations`, `reportStatus`), `qawolf legacyTrigger` (`find`, `pause`, `resume`) and `qawolf skill` (`get`, `list`) — and a `--workspace-id` flag on `qawolf run create`.

## 1.32.0

### Minor Changes

- f947424: `qawolf automate` has been removed. The command asked QA Wolf to automate draft flows, and it is deprecated. Running it now reports an unknown command.

  The public API endpoint behind it is unchanged, so anything that calls QA Wolf directly still works.

## 1.31.0

### Minor Changes

- 318aa36: A 404 from the QA Wolf API now names what the command could not find, instead of telling everyone to check `--env`. A runner-targeting command says the runner is not running, names it, says whether `--runner`, `QAWOLF_RUNNER_ID` or this directory's stored default chose that id, and gives the launch command. `qawolf run get` says there is no such run on this team, and that ids printed by `qawolf runner run` are the runner's own — read those with `qawolf runner events run-status --run <id>`. Only a request that really is scoped to an environment still points at `--env`.

  A failed `@qawolf/cli/runner-sdk` call now carries that second line as `errorDetail`, which the SDK used to build and throw away.

  These failures now exit `8` rather than `4`. Exit `4` means retry; a runner that was terminated or idled out never comes back, so a caller that kept retrying burned its budget on an id that could not work. Bound your retries on `4` as before, and stop on `8`.

### Patch Changes

- 42212e1: A 404 on a trigger, issue, flow, agent session or file now names that record and the id it was asked for — `QA Wolf has no trigger trg-1 (HTTP 404).` It used to name the endpoint instead, which read as though the endpoint itself were gone. A request with no such id to name says it matched nothing, rather than that it could not be found.
- 7168a30: `qawolf flows run` now resolves the tsconfig path aliases a flow imports through. A flow that imported `@utilities/gpt-helpers.ts` used to fail with `Cannot find package '@utilities/gpt-helpers.ts'`, because the local run handed the alias straight to Node, which went looking for an npm package by that name. The staged copy of your project is now rewritten so every alias becomes the equivalent relative import, which is what the platform runner does before it runs a flow. The aliases come from `compilerOptions.paths` in your project's `tsconfig.json`, the same table and the same rules the platform reads.

  Overlapping alias patterns now pick the target TypeScript picks. An exact pattern beats a wildcard, the longest matching prefix wins among wildcards, and the text after the `*` has to match too, so `@utilities/email/*` no longer loses to `@utilities/*` depending on the order the two are written in.

  An alias that still does not resolve now says so. The failure used to tell you to declare `@utilities/gpt-helpers.ts` in `package.json` "dependencies" and run npm install, which could never work. It now points at `compilerOptions.paths` in your tsconfig.

## 1.30.0

### Minor Changes

- 031c0a7: `qawolf agent send` and `qawolf agent get` are now hand-written commands with a `--follow` flag. With `--follow`, the command stays attached to the session. It prints each reply once, as it arrives. It exits when the session settles: 0 for completed, non-zero for failed or cancelled.

  A followed session can ask a question. In a terminal, the CLI shows the question and asks for an answer. It offers a list when the AI gives a fixed set of answers, and free text when it does not. It sends the answer to the same session and continues to follow. In a pipe, a CI job or agent mode, the CLI prints the question and the command that answers it, then exits 0.

  In `--json` and `--agent` mode, a follow ends with one line that holds the whole session object. This is the same object `qawolf agent get` answers with. A script can read the final status, the session id and the url from stdout.

  `qawolf agent send` remembers the session it starts. A later `qawolf agent get --follow` in the same directory needs no id. `--session <id>` and `QAWOLF_SESSION_ID` name a different session. `--timeout` sets how long a follow waits. The default is 30 minutes.

  `qawolf agent send --file-paths <path...>` names files the request is about, uploaded first with `qawolf file requestUpload`. The AI reads them from team storage instead of the message.

  Two flags changed name from the generated commands in 1.23.0. The message is now the first argument of `agent send`, not `--message`. `--session-id` is now `--session` on both commands. `--environment-id` still reads `QAWOLF_ENVIRONMENT`, and `--workspace-id` is still available for a credential that is not bound to one workspace.

  The QA Wolf platform reports only that a session is at work. A follow prints each reply as it arrives and shows a wait line between them. It shows more when the platform reports more.

- 15759eb: `qawolf runner launch` now says where the runner can be seen: a QA Wolf page showing its live screen, which a person can also drive with their own mouse and keyboard. A freshly launched runner has no screen yet — the page waits until the runner's first run starts one. It prints the address whether it started a runner or attached to one already running under that id, and so does a command that launched its own runner. `--json` carries it as `url`, and `qawolf runner list --json` carries it on every runner; the table leaves it out, since an address beside a 63-character id outgrows a terminal.

  The page opens for anyone on the runner's team, however the runner was launched, so the address is worth handing to a colleague who asks what your runner is doing.

### Patch Changes

- 5121dba: `qawolf flows pull`, and the runs that pull on your behalf, now mirror team-storage assets with an organization or user API key. The pull used to stop with "Team storage requires a team API key" because such a key reaches many teams and names none. The environment being pulled names its team, so the pull now reads that team's storage. A team API key and a browser session behave as before.
- 36ea00d: Flows that import `startWireGuard` from `@qawolf/testkit` no longer fail with `SyntaxError: The requested module '@qawolf/testkit' does not provide an export named 'startWireGuard'`. The CLI now installs `@qawolf/testkit` 1.2.1, the version that exports the helper.
- a040bd1: The compiled binary runs web flows again. In 1.29.0, every `qawolf flows run` from the binary failed with `Cannot find module '@napi-rs/keyring'`. The worker subprocess that runs a flow loaded the keyring addon at startup, from a directory where it does not exist. The keyring now loads on first use, when a command reads or writes stored credentials, and `@qawolf/flow-targets` ships inside the bundle.

## 1.29.0

### Minor Changes

- f443bac: `qawolf runner inspect elements` can now find elements by a hand-written selector: `--selector "<selector>" [--strategy xpath|ios-predicate|shadow]` (strategy defaults to `xpath`), alongside the existing `--x`/`--y` and `--text`/`--partial`. This is the mobile equivalent of `inspect element-html --selector` on a browser runner — the only way before this was injecting a `console.log` via `runner exec` and reading the count back out of `runner events console`. An unparseable selector answers `invalid-selector`, distinctly from a selector that parsed fine but matched nothing (an empty `matches` list) — the same distinction `highlight-selector` draws on a browser runner.

  Breaking change: `--by` is no longer a flag on `elements`. Which of the three ways to search you used is now evident from which flags are present (`--x`/`--y`, `--text`/`--partial`, `--selector`/`--strategy`), and the three refuse to mix. A script passing `--by point` or `--by text` needs to drop it.

## 1.28.0

### Minor Changes

- 6871ff6: Upgrades `@qawolf/api-contracts` to `0.53.0`.

  That release adds two contract families, and the generator adds one public-API command for each contract in them. `qawolf trigger create`, `get`, `find`, `update`, `pause`, `resume` and `delete` manage the triggers that start runs on a schedule or when a deployment is reported. `qawolf file requestUpload` and `qawolf file requestDownload` hand back a URL for putting a file into team storage and reading one back out.

  `qawolf agent get` now takes `--cursor`, and answers with a `nextCursor`. Passing one check's `nextCursor` as the next check's `--cursor` returns only the replies that followed it, instead of every reply from the start of the session.

  The mobile inspect contract also gained an `invalid-selector` answer, which `qawolf runner inspect` now reports by name rather than as an answer it does not recognise. No flag reaches the request that produces it yet.

## 1.27.0

### Minor Changes

- 6cecbf9: `qawolf runner act --screenshot <path>` asks the runner to answer with a JPEG of its screen after the action and writes it the way `runner screenshot` does: to the file, or to stdout with `-`. One call per computer-use step in place of act, a wait and screenshot. An action that reached the screen and did not take effect answers with a screenshot too, so a refusal still leaves a picture of why. The runner SDK's `act` verb takes the same option as `withScreenshot`.
- b172792: `qawolf runner screenshot --out -` writes the JPEG bytes to stdout instead of a file. Stdout carries the image alone; the confirmation, a JSON line under `--json`, goes to stderr.

## 1.26.0

### Minor Changes

- 9db7b9c: Upgrades `@qawolf/api-contracts` to `0.52.0`.

  That release adds two endpoint contracts, and the generator adds one public-API command for each. `qawolf email registerAddress` registers an inbox address for the workspace. `qawolf run stop` stops a run, including its queued flows and automatic retries.

  The release also rewrites the descriptions of `qawolf agent send` and `qawolf agent get`. Both now say to share the session URL the send returns, and how often to poll while work is running.

  It adds a `withScreenshot` option to `runner.performAction` as well, which no command uses yet.

### Patch Changes

- d56f70b: `qawolf flows pull` now downloads team-storage assets when you sign in through the browser. Before, the pull stopped with "Team storage requires a team API key" after it had already downloaded the flows and the environment variables.

  The CLI asked the API who the credential belonged to, and used the team from the answer. A browser session has an organization and a user in that answer, but no team, so the CLI refused it. A browser session does name the workspace you chose, and a workspace is a team, so the CLI now uses that.

  An organization API key with no workspace still gets the same message, because such a key reaches many teams and names none.

- b1fc890: Commands that read the platform API now exit with their own status code on Windows. The CLI stopped the process as soon as a command was complete. If the reply was still in the process of teardown, Windows builds of Node stopped with an assertion failure, and the crash code replaced the code of the command. The output was correct, but a script could not tell success from an authentication failure or a refused payment. The CLI now records the status code and lets the work that is in progress complete. A 2 second backstop stops a run that keeps the event loop busy, which is what a flow run does with its browsers.

  The CLI makes a background request to the npm registry to find a new version. It now stops that request when the command is complete.

  An interrupt also keeps its exit code. Ctrl+C gave the same crash code when it stopped a command during a reply. The CLI now runs the cleanup, then gives the work in progress 150 ms to complete before it stops. A second interrupt stops the process immediately.

## 1.25.0

### Minor Changes

- b1ed5f7: `qawolf auth login` now asks how you want to sign in. Choose `Browser` to sign in with your QA Wolf account, or `API key` to paste a team key as before. The browser option shows a short code, opens the verification page, and waits until you confirm the code. If the CLI cannot open a browser, it prints the URL for you to open.

  The CLI keeps the session in the system keychain, and falls back to a file that only its owner can read. It refreshes the session automatically before the access token expires, and `qawolf auth logout` removes both the session and the API key. An API key still takes precedence over a browser session.

  Browser sign-in needs no local configuration: the CLI asks the QA Wolf deployment it points at which sign-in application to use, so it works against any host that publishes browser sign-in. A deployment that offers no browser sign-in says so, and you can run the command again and choose the API key path.

- da4e44e: A prompt that shows more than eight items now lets you type to filter the list. This applies to the organization and the workspace prompts, where an account that reaches many organizations gets a long list.

  The filter matches a name, a slug, or an id. It ignores letter case, and it reads a space and a hyphen as the same character, so `acme retail` finds `acme-retail`. The arrow keys and Enter continue to operate as before, and an empty filter box shows the full list.

- 12f031b: After a browser sign-in, the CLI now asks which organization to work in, then which workspace inside it. It asks only when there is more than one to choose from.

  The new `qawolf auth switch` command changes the workspace later without signing in again. Set `QAWOLF_WORKSPACE` to choose without a prompt. It accepts a workspace name, slug, or id, and finds the organization for you. Add `QAWOLF_ORGANIZATION`, which accepts an organization name or id, when the same workspace name occurs in more than one organization.

  Public API commands send the workspace you chose, so a change takes effect immediately. Changing workspace needs no new token. `qawolf auth whoami` lists the workspaces each of your organizations contains.

## 1.24.0

### Minor Changes

- 123577c: `qawolf runner list` now asks the platform which runners your team has running, so it shows runners launched from another directory, another machine, or an earlier session, and always shows each runner's family. Upgrades `@qawolf/api-contracts` to `0.47.0`, which adds the `runner.list` contract behind it.

## 1.23.0

### Minor Changes

- b97950c: Upgrades `@qawolf/api-contracts` to `0.40.0`.

  That release adds three endpoint contracts. The generator adds one public-API command for each contract. `qawolf agent send` tells the QA Wolf AI to do work, in plain language. `qawolf agent get` reads the replies from that work and shows its status. `qawolf run diagnose` records the failed flows of a run as reproductions of a bug report or a maintenance report.

  The release also changes the description of `qawolf issue addFlows`. The new description points to `run.diagnose` for bug reports and maintenance reports.

### Patch Changes

- f39c45b: Built with Bun 1.4.2 instead of 1.3.13. The standalone `qawolf` binary starts about 2.5x faster (492 ms to 188 ms for `qawolf --version` on a laptop). The npm bundle is produced by the same bundler version and is meant to behave exactly as before.
- fe5bdab: The npm package no longer bundles webdriverio and the rest of the mobile stack. Mobile runs load it from the managed runtime that is installed on first use. `dist/cli.js` shrinks from 6.6 MB to 1.1 MB and every command starts about 25 ms sooner under Node. The compiled binary is unchanged.
- f42b285: The npm bundle no longer inlines the TypeScript compiler. It loads the installed `typescript` package only when a runner command or the runner SDK walks a flow's imports. `dist/cli.js` shrinks from 16 MB to 6.6 MB, `dist/runner-sdk.js` from 9.3 MB to 0.4 MB, and every command starts about 70 ms sooner under Node.

## 1.22.1

### Patch Changes

- 24bde4f: Upgrades `@qawolf/api-contracts` to `0.39.0`.

  That release adds the `authConfigResponse` schema, which gives the WorkOS client id that a client must send to start a device authorization grant. No command changes: the CLI does not read the schema yet, and the release adds no endpoint contracts for the generated public-API commands.

## 1.22.0

### Minor Changes

- 3b259c8: `qawolf run create` forwards `QAWOLF_CHAT_SESSION_ID` as `chatSessionId`, so a run started from a chat session reports its result back into that chat. Pins `@qawolf/api-contracts` 0.38.0.

  The contract rejects `aiTaskId` and `chatSessionId` together, and an AI task pod that holds a conversation exports both variables, so the CLI sends one: an explicit flag beats an ambient variable, and when both are ambient the task id wins, which is the id such a pod sends today.

## 1.21.0

### Minor Changes

- a13c3bb: `qawolf flows list --remote` accepts `--ai-task-id`, listing the flows on that AI task's branch — drafts included — instead of the ones the environment holds at its latest reconciled commit. It defaults to `QAWOLF_AI_TASK_ID`, which an AI task runner already sets, so the flag is only needed to point at another task.
- 7d73a85: Add `@qawolf/cli/runner-sdk`, a typed library for driving interactive runners in process rather than by spawning `qawolf runner`. Every verb names the runner it addresses, so nothing is launched or billed implicitly, and answers come back as the `@qawolf/api-contracts` output types rather than parsed stdout.

### Patch Changes

- 5444be5: `qawolf runner exec` now tells apart a runner with nothing attached to evaluate a snippet (`runner-cannot-evaluate-snippets`, exit `2`, which will never clear) from one that could not be reached (`runner-unreachable`, exit `4`, which may still be starting or busy) instead of reporting both the same way. Only the unreachable message warns that the snippet may still be executing, since only that case can have taken effect before its answer was lost.
- e6971f2: Name the image-diff run event correctly wherever `promote-snapshot` points at it. Its type is `imageDiffArtifact`, so the documented `jq 'select(.type == "image-diff-artifact")'` filter matched nothing, and the failure message shown when a path is wrong sent readers after an entry name that does not exist — in both cases leaving the two paths the command requires unfindable.

## 1.20.1

### Patch Changes

- c0c1fe5: Point the `qawolf-cli` skill's reference files at absolute raw URLs, so a harness that loads `SKILL.md` without its surrounding directory can still reach `references/runner.md` and `references/run-results.md`.

## 1.20.0

### Minor Changes

- 0dbf27d: `flows list` now shows the tags of each flow.

  `flows pull` gets the tags of an environment and writes them to the manifest. A failed tag request does not stop the pull, and it does not erase tags from an earlier pull.

  Local `flows list` no longer sends `tags: []` for a flow it did not pull. The `tags` key is absent when the tags are unknown, and `[]` only when the flow has none.

- 33ebe2f: `flows run --env` can now run from the pulled copy when the platform is not reachable. The fallback applies only when the platform did not answer — a connection failure or a timeout. An answer from the platform, for example an unknown environment or a rejected key, stops the run and shows that answer.

  A pulled environment resolves by its id, its slug, or its display name — every form the CLI can show.

- 8f5d2cf: `flows run --tag` and `flows list` now handle flows from more than one pulled environment. When a tag matches flows in several environments, an interactive run asks which environment to use, and `--all-envs` runs every match. The CLI warns when `--all-envs` has no effect: with `--env`, or without `--tag`.

  `flows list` shows the environment of each flow, and `flows list --env` filters to one pulled environment without a platform call. An unknown `--env` value lists the environments that are on disk.

- 337a4cc: `flows run` and `flows list` accept `--tag <name>` to select only the flows that carry that tag. Give the flag more than one time to select more than one tag.

  With `--env`, the CLI reads the tags from the platform. If the platform is not reachable, the CLI uses the tags from the last pull and shows a warning. Without `--env`, the CLI always uses the tags from the last pull.

  A tag that matches no flows stops the command with an error. If the tag does not exist on the team, the error names the closest known tag.

### Patch Changes

- 1776b65: `flows pull` now records the alias and the display name of an environment in the manifest.

  This makes a pulled directory recognisable without the platform. The id stays the source of truth, because an alias can change.

## 1.19.2

### Patch Changes

- c98d2db: The `QAWOLF_RUNNER_ID` shadow warning added in the previous release no longer suggests `export QAWOLF_RUNNER_ID=<launchedId>` as a fix, since that repoints every other runner-less command too rather than just the one you meant; `--runner <launchedId>` is the only fix it now names. `references/runner.md` documents the new warning alongside the resolution order it stems from.

## 1.19.1

### Patch Changes

- 81212ec: `qawolf runner launch` now warns when `QAWOLF_RUNNER_ID` is set to a different runner than the one just launched, since that variable outranks the directory default and would otherwise send runner-less commands to the stale runner without any indication why.

## 1.19.0

### Minor Changes

- c96c7cf: Add `qawolf runner inspect session|contexts|page-source|elements`, mobile-only arms alongside the existing browser ones, for a runner's Appium session status, its WebView contexts, the current context's page source, or elements at a point or carrying some text.

  `qawolf runner act` now answers `action-not-supported-on-mobile` for an action with no touchscreen equivalent (`double_click`, `scroll`, `move`, `keypress`, `navigate`, or a `click` whose `--button` is not `left`) instead of failing some other way.

  This depends on `@qawolf/api-contracts` publishing the `runner.inspectMobile` contract and mobile dispatch added for ARC-556; it ships once that dependency is bumped in a preceding release.

## 1.18.0

### Minor Changes

- b19e8b6: `flows list --remote --json` now includes each flow's `url`, the flow page on the platform. The agent skill explains that a flow gets a platform page only once it is on the environment's flow code branch and how to land it there.
- 87dbe54: `qawolf runner list` names the runners a directory holds that are still running, and marks the one a command with no `--runner` would reach. Every runner is looked up before it is listed, so one that idled out is absent rather than reported, and the lookup neither starts a runner nor resets an inactivity clock.

## 1.17.1

### Patch Changes

- ff34821: `qawolf runner run` now falls back to `QAWOLF_ENVIRONMENT` when neither `--env-id` nor `--env-file` is passed, so the one export that already sets a default for `qawolf flows` covers a runner run too. `--env-id` still wins over it, and `--env-file` suppresses it so a run reading a dotenv file is not handed a second environment on top.

  The run reports on stderr which environment it picked up. A run that was given none before is now given one, and those variables reach the flow's code, so it should never happen silently.

## 1.17.0

### Minor Changes

- 1ae524c: An environment variable a run sends with `--env-file` may now be up to 16 KiB, up from 8 KiB. The CLI checks the cap locally before any round trip, so it refused at 8 KiB whatever the platform accepted.

  Upgrades `@qawolf/api-contracts` to `0.34.0`, which carries the raised cap and the `environmentId` field `--env-id` sends.

- 1ae524c: `qawolf runner highlight-selector [selector]` draws on a runner's live page so the next screenshot shows what a selector matches. Omit the selector to clear it. A selector the page read but that matched nothing exits `0` and reports the count, while one the page could not read at all exits `2`, so a bad locator is told apart from a locator pointing at nothing.

  `qawolf runner promote-snapshot --screenshot <path> --baseline <path>` accepts a run's screenshot as the new baseline for an image diff, on the runner that produced it. Both paths are the ones the diff reported on the `run-events` journal stream.

- 54b5912: `qawolf runner run --env-id <id-or-alias>` gives a run the variables of a QA Wolf environment. QA Wolf reads and decrypts them itself, so the values never leave the server, nothing has to be pulled to disk first, and the caps that bound `--env-file` do not apply to them. That makes it the only way to run a flow whose environment holds something large, such as a session cookie.

  `--env-id` and `--env-file` each give the run its whole environment, so passing both is refused before a runner is addressed rather than one silently winning.

## 1.16.0

### Minor Changes

- 20d56c3: A run may now carry up to 200 environment variables, up from 100. The CLI checks the cap locally before any round trip, so it refused at 100 whatever the platform accepted.

  Upgrades `@qawolf/api-contracts` to `0.32.0`, which also adds two runner failure reasons. `qawolf runner inspect` against a mobile runner now says so instead of reporting an unknown answer, and `qawolf runner act` says what a touchscreen does instead when it cannot perform the action as asked.

### Patch Changes

- b278e7d: `qawolf runner run --lines <lines> --lines-file <path>` no longer fails when the named file has not changed since the last run on that runner.

  Delta shipping withholds a file whose content hash matches what the runner already holds, so an untouched page object was dropped from the payload and the platform refused the run with `A selection must name a file carried in files.` The selection's file now always travels in full, alongside the entry point and `package.json`.

- 7960eb0: Runner calls now wait 90 seconds instead of 60, so the first action on a fresh runner outlives the platform's browser-start wait instead of timing out client-side.

## 1.15.0

### Minor Changes

- 2b9fcf6: The new command `qawolf run reattempt` requests new attempts for a run's flows, in the same run. A flow is eligible when its result is failed or canceled, and QA Wolf completed its automatic retries. Omit `--flow-ids` to reattempt all of the eligible flows. A run that is fully investigated does not accept reattempts.

  The commands `qawolf environment find`, `qawolf tag list`, and `qawolf tag create` accept a new `--workspace-id` flag. Give the workspace when you authenticate with an organization key or a user key.

  `qawolf run create` now reports the flows that it left out of the run. Each entry in `excludedFlows` gives the flow and the reason: `deleted` if the flow was deleted, or `not-on-branch` if the flow has no file at the commit that the run was created from. Flows that you select with tags are not reported.

## 1.14.0

### Minor Changes

- 6bf56f9: `qawolf flows run` now exits 2 when the pattern selects nothing runnable. It previously exited 0, so a typo'd pattern or a mis-scoped CI shard reported success with no flow executed. Three cases changed: the pattern matches no file, the matched files declare no `target`, and every matched flow has a target the CLI cannot run locally (iOS, Basic, Electron). The `--env` path already exited 2 for its own no-match case.

  Pass `--allow-no-match` to keep the old exit-0 behavior where an empty selection is expected.

### Patch Changes

- b5673eb: Exit with code 3 when the API rejects the key with HTTP 401.

  Before this change, a command that sent an invalid `QAWOLF_API_KEY` exited with code 1, which the documented contract reserves for flow failures. Only a missing key exited with code 3. Now the public API commands and `qawolf auth whoami` exit with code 3 for a missing key and for an invalid key. A CI wrapper that branches on the exit status can now tell an auth failure from a test failure.

## 1.13.0

### Minor Changes

- 2def6d5: Map nested contract inputs to CLI flags.

  A generated command now derives one flag for each leaf of a nested object, for example `--metadata-commit-sha` for `metadata.commitSha`. The command reassembles the flag values into the nested input before it validates and sends the request.

  A union of object branches no longer requires a shared literal discriminator. A field that every branch requires stays a required flag. The other fields become optional flags. The contract validates the assembled input locally before the CLI sends a request. Branches that are strict objects reject an invocation that mixes branches.

  The command build fails with a clear error when two fields produce the same flag name, or when union branches disagree on the schema of a shared field.

- 3dec60a: The `qawolf runner` group speaks `@qawolf/api-contracts` 0.27.0, gains four commands, and ships a run's files by walking the flow's imports instead of reading the whole directory.

  `qawolf runner run` now sends the flow file, everything it imports, and your `package.json` and `tsconfig.json`. Nothing else travels. Before this change it read every runnable file under the working directory, so on a project of a few thousand files it built a payload the platform refused on size and the run never started; you had to run from a directory holding the flow and little else. Imports are followed the way a run from the QA Wolf app follows them, including its limits: relative paths and `tsconfig.json` aliases, resolving `.ts` and `.js`, and not following `export ... from` or `require()`.

  After the first run on a runner, later runs send only the files whose content changed. The baseline lives in `.qawolf/runner-files.json`. A switch to another runner ignores it, a runner that turns out not to hold what was claimed gets the whole set resent, and `--json` reports which happened as `fileSync`.

  `qawolf runner run --lines 12-40` runs those lines against the browser as it stands, so you can iterate on one step without paying for the whole flow to reach it again. `--lines-file` says where the range lives when it is not the flow file, and the positional is now `<flowFile>` in the usage line because two file paths with one unlabelled is easy to get backwards. `--env-file` gives the run environment variables from a dotenv file, in the format `qawolf flows pull` writes.

  `qawolf runner inspect` reads one thing off the live page and prints it on stdout by itself: `element-html --selector`, `page-html`, or `variable --name`, which is a shorter path to a value than printing it from a snippet and reading it back out of the `console` stream. `qawolf runner stop-run` stops what a runner is executing and leaves the runner up. `qawolf runner import-package` installs a package into a live run so a snippet or a selection can import it without a full run to reinstall dependencies.

  Two breaking changes to the `runner` group. `qawolf runner stop` is now `qawolf runner terminate`, which better separates ending a runner from stopping a run on one. And `--name` takes a runner family, `playwright`, `android`, `ios` or `basic`, in place of an image name like `node20WithPlaywright`. Every runner verb also reports a failure as an `outcome` of `failure` with a `failureReason`, in place of one outcome per condition, so `--json` consumers reading `outcome` for a specific condition need to read `failureReason` instead.

### Patch Changes

- 7b9e665: The managed runtime can now load `expect-webdriverio`.

  The runtime installs its packages with `--legacy-peer-deps`, which does not install peer dependencies. `expect-webdriverio` needs `webdriverio`, `@wdio/globals` and `@wdio/logger` as peers, and the runtime had none of them. An import of `expect-webdriverio` stopped with `ERR_MODULE_NOT_FOUND`. The runtime now installs these three packages.

  This does not yet make `expect` available in an Android flow. The runner does not start the mobile `expect`, so a flow that calls `expect` continues to fail. This change removes one of the two causes.

## 1.12.0

### Minor Changes

- 47c7ec9: The managed runtime uses Appium 3.6.0 and the UiAutomator2 driver 8.4.0.

  Appium 2.11.3 installed five copies of `axios` before version 1.15.1. These versions have a header injection defect (CVE-2026-42035). Appium 3.6.0 installs one copy of `axios` 1.18.1.

  `appium` becomes a development dependency. The CLI does not import it. It starts Appium from the managed runtime directory. An install of `@qawolf/cli` is thus smaller: 413 packages in place of 797.

  The managed runtime directory has a new name, so the CLI installs the runtime again when you first run a flow.

- fd89edd: The new command `qawolf issue addFlows` adds flows to a coverage request. Flows that the coverage request already covers stay covered.

  You cannot add flows to a bug report or a maintenance report. These reports link to flows through the runs that reproduce them.

### Patch Changes

- b656edf: The CLI now reads flow names that contain quote characters.

  Before this change, the parser stopped the name at the first single quote or double quote. The parser ignored which quote started the name. Thus the name `Shopper's cart` became `Shopper`. The parser also did not find the target of that flow. A flow without a target does not run. Therefore `qawolf flows run` skipped the flow and showed the message `No flows matched.` The command `qawolf flows list` showed the short name.

  The parser now records the quote that starts the name. It also accepts a backslash before a quote. Thus the parser correctly reads the names `"Say \"hi\""` and `'Shopper\'s cart'`. The parser accepts a name in backticks. A name that contains `${...}` stays dynamic, because the value is only available at run time.

  Two more target forms now work. The CLI reads the target from an options object that contains a second object before the `target` key. The CLI also reads a target in backticks.

## 1.11.2

### Patch Changes

- 50debf1: `npx @qawolf/cli` and `npm install @qawolf/cli` no longer stop responding.

  The CLI pinned `expect-webdriverio` 5.6.5 as a dependency. `@wdio/globals` 9.31.0 then started to require `expect-webdriverio` 6.0.5 or later. npm cannot obey both rules, and it does not report an error. It searches instead, and the install can run for more than 30 minutes.

  `expect-webdriverio` is now a development dependency. The CLI does not import it, so nothing changes when you run a flow.

- f3c38a8: The CLI no longer finds flow files in `node_modules`.

  The default pattern is `**/*.flow.{ts,js}`. Some packages use `.flow.js` for a different purpose, because it is also the file name convention of the Facebook Flow type checker. The CLI read these files and showed them as flows. `qawolf flows list` showed a flow for each one. The name came from the file name, because the file has no `flow()` call.

  The CLI now ignores `node_modules` when it looks for flow files. The search is also much faster, because a dependency tree contains most of the files in a project.

  This does not change how a flow finds a package. A flow that imports a package continues to work.

## 1.11.1

### Patch Changes

- 4eb936c: `qawolf flows run` no longer drops packages that sit in the project's `node_modules` without being declared in `package.json`. The runner reuses the whole `node_modules` when it holds every declared dependency. When one declared dependency is missing, the runner installs the declared set into the run directory instead. That install carried only the declared packages. An undeclared import therefore stopped resolving because of an unrelated missing package. The install now also links the remaining packages from the project's `node_modules`.

  The run reports what happened. It warns which `node_modules` it did not reuse, what that directory is missing, and which undeclared packages it carried over. In `--json` mode, a failure from an unresolved package now carries the same hint that human and agent runs already printed.

## 1.11.0

### Minor Changes

- b802727: The CLI has a new `qawolf issue update` command. It changes the description, name, priority, or status of an issue that the team owns. Fields that you do not give stay unchanged. The command was absent because an earlier contract gave the input as a union of branches, which has no flat set of fields for the command generator to make flags from. The installed contract gives the input as one object, so the generator makes the command from it like the other issue commands.
- 1109f10: The `qawolf-cli` skill has a new reference file, `references/run-results.md`, for reading what `qawolf run get` returns. It explains the fields that a passing run does not show, such as a flow's failure diagnosis; the rules for the artifact URLs, which expire and can give a 404; and how to read the Playwright trace that `traceUrl` downloads. A trace is newline-delimited JSON, so an agent in a shell can pair each call with its result and find the failure without the trace viewer. The field list is generated from the contract, so it cannot drift from the installed version. Command help is unchanged.

### Patch Changes

- bad54bc: The help for a generated command now lists the permitted values of a flag that accepts a closed set, such as `qawolf issue update --status` or `qawolf issue find --statuses`. Before, these flags showed no values, and a caller found them only from the error message of a rejected command. The values come from the contract, so they cannot disagree with what the API accepts. A flag that already has help text keeps it, and the values come after it.

## 1.10.0

### Minor Changes

- 05e2572: `qawolf runner run --follow` now reports only the run's status — an "in progress" line, then whether it passed or failed — instead of streaming every log line the run produces. The full log stream is available behind the new `--logs` flag, and two more flags mirror further streams into the follow as JSON lines: `--run-events` for the run's progress events and `--recorder-events` for the browser actions the runner records after an anchor taken just before submission. Each stream flag implies `--follow`. Anything parsing a followed run's stdout should expect at most one in-progress status entry by default and read the outcome from the exit code; pass `--logs` to keep receiving log lines, and follow one stream flag at a time when parsing — combined mirrors interleave without a stream label.

## 1.9.2

### Patch Changes

- 62d07c4: move appium-uiautomator2-driver to devDependencies and remove it from the managed runtime

  The runtime does not load this driver from node_modules. Appium loads it from APPIUM_HOME, where `qawolf install android` installs it.

  The devDependency stays so the build can read the pinned version for the APPIUM_HOME install.

  This prevents lockfile churn in consumer repositories when a future driver version ships a problematic npm-shrinkwrap.json.

- a442520: Teach the shipped `qawolf-cli` skill the runner group, written for a harness that has a shell, an API key and its own vision model and none of QA Wolf's tooling.

  The guide is a skill resource rather than part of the skill body, so it costs nothing until a runner is what the task needs. It leads with what is expensive to discover: relaunching an id attaches rather than billing a second pod; a runner launched for you has a fresh browser with nothing signed in and no page open; only a run starts the screen, so a screenshot before one fails however long you wait; the recorder carries the `locator` and `alternates` a screenshot cannot give you; `exec` returns whether a snippet ran and not its value, so results come back through the `console` stream; and an unreachable answer from `qawolf runner run` does not mean the run did not start, so resubmitting bills a second one. Auth and the reads-versus-writes framing account for the group as well.

## 1.9.1

### Patch Changes

- 3268fd4: `qawolf install android` now installs the uiautomator2 driver at 4.2.9 rather than 3.7.0, which carries patched `body-parser`, `cross-spawn`, `path-to-regexp` and `brace-expansion`. The driver pins those itself through a bundled `npm-shrinkwrap.json`, so bumping the driver is the only thing that can move them.

  A machine that already has the driver keeps the version it has, because `install android` skips the step whenever a uiautomator2 driver is present. Updating it by hand needs `APPIUM_HOME` pointed at the CLI-managed Appium home — a bare `appium driver update` would update your default `~/.appium` instead and leave the CLI still on 3.7.0:

  ```bash
  # macOS
  APPIUM_HOME="$HOME/Library/Application Support/qawolf-nodejs/appium" \
    appium driver update uiautomator2
  # Linux
  APPIUM_HOME="$HOME/.local/share/qawolf-nodejs/appium" \
    appium driver update uiautomator2
  ```

  `qawolf doctor` only checks that a uiautomator2 driver is present, so it passes on 3.7.0 too. To confirm the version, run `appium driver list --installed` with the same `APPIUM_HOME`.

- c213833: `qawolf runner` commands now wait up to 60 seconds for the platform to answer, up from 15. Runner calls are answered by a live runner doing the work — starting a browser, evaluating a snippet, capturing a screen — and the first action on a fresh runner regularly needs longer than 15 seconds, which made the CLI report a timeout for work that was still finishing.

## 1.9.0

### Minor Changes

- 8c97c28: Update `@qawolf/api-contracts` to 0.25.0. Environment responses now identify
  the default environment, and `qawolf run get` includes attempt artifacts and
  failure diagnoses when available.
- d2460a7: Add `qawolf runner screenshot`, `act`, `exec` and `keepalive`, so a caller with a shell and its own vision model can close the see-and-act loop against an interactive runner.

  `qawolf runner screenshot` writes the runner's screen to a file, decoding the image on the way, and keeps the three ways it can have no image apart: the runner has not run anything yet, so nothing has started its screen (run a flow); the screen is up but cannot serve this instant (retry); the runner has no screen at all (launch a different image). `qawolf runner act <action>` performs one raw action in the computer-use vocabulary a vision model emits, validated against the published schema before it is sent, and accepts a whole action as JSON on stdin so a model's tool call can be forwarded unchanged. `qawolf runner exec <file|->` evaluates a snippet against the live page, with `--file` to give it the scope of one of your own files; it reports whether the snippet ran, and points at the `console` stream for anything it printed. `qawolf runner keepalive` resets a runner's inactivity clock for a caller that pauses between actions.

- 7275358: Add `qawolf runner`, a command group for driving an interactive runner on the QA Wolf platform.

  `qawolf runner launch` starts one and makes it this directory's default; `qawolf runner stop` stops it. `qawolf runner run <file>` ships the current directory's runnable files and runs a flow on the runner, and with `--follow` streams the run's logs until the run settles. `qawolf runner events <stream>` prints a runner's journal one entry per line, so `--tail`, `--since`, `--run` and `--follow` compose with `grep` and `jq`; `--json` prints the whole envelope. Every `--follow` is bounded by `--timeout` (an hour by default), because reading a runner keeps it alive and billing.

  Runner-targeting commands take an optional `--runner <id>`, falling back to `QAWOLF_RUNNER_ID` and then to the runner stored for the directory. A command with no runner available launches one and says so, naming it, so a caller knows the browser it is now driving is fresh. A launch that fails still names the runner it was launching, because a launch whose answer was lost may have started one: relaunching that same id attaches to it rather than starting a second.

  Under `--json`, and so in CI, a followed run's logs are printed as journal entries rather than as bare text, which keeps everything the command writes to stdout parseable as one stream.

### Patch Changes

- a76fbcd: `qawolf runner screenshot` asks for a runner that already has a screen instead of starting one, and `qawolf runner exec` names the missing page rather than the runner's image.

  A runner's virtual desktop starts with its first run, so a runner launched to serve a screenshot would have no screen and could only answer `screen-needs-a-run`. `screenshot` refuses instead, and names both things it needs: a runner, and a run on it. That also keeps the group readable, because no `read` command starts a runner.

  A `node20WithPlaywright` runner with no live page does run a browser and simply has nothing open on it yet, so `qawolf runner exec` points at the page rather than at the runner's image. Checking the image stays as the secondary possibility, since it is the case that never clears.

- 7275358: `qawolf runner` now passes on the reason QA Wolf gave for refusing a request, instead of only the status code.

  Running a file that is not a flow used to answer "runner.runFlow request failed (HTTP 400)" and stop there, while the server had already said which file was wrong and that an entry point has to be a flow file under `src/flows`. That sentence now reaches the caller, on `run`, `stop`, `screenshot`, `act` and `exec` alike.

## 1.8.1

### Patch Changes

- e8e5c96: update tar to 7.5.21 and refresh transitive dependencies to patched versions
- 8acd430: remove the unused appium-xcuitest-driver dependency

  The CLI does not support iOS targets, so it never installs, loads, or resolves this driver.

  The driver ships a bundled npm-shrinkwrap.json that makes npm write 41 extraneous entries into the package-lock.json of consumer repositories on each install.

  The managed runtime environment now installs approximately 430 fewer packages.

## 1.8.0

### Minor Changes

- b5fbb8a: Update `@qawolf/api-contracts` to 0.24.0. `qawolf runner takeScreenshot` joins
  the generated commands, and `qawolf run create` takes `--ai-task-id`
  (also readable from `QAWOLF_AI_TASK_ID`).

## 1.7.5

### Patch Changes

- 8680389: Show a per-file counter while `flows pull` downloads team-storage assets. The progress line now reads "Downloading team-storage assets (2/12)" and advances as each file starts. The total counts only files that download; reused and skipped files are not included. In human mode the spinner label updates in place, and when a download fails the error line keeps the last counter so you can see where it stopped. Agent mode writes one progress line per file to stderr. The json output does not change.
- 8094697: Let large signed-URL downloads finish on slow links. Before this change, flow-bundle and team-storage asset downloads had a fixed 30-second deadline for the full download. A large asset, for example a video file, could not finish in time and `flows pull` failed with a timeout. The 30-second window is now a stall timeout. The timer resets each time data arrives, so a slow download that makes progress can run to completion. A download that receives no data for 30 seconds still fails, and the error message now says the download stalled.
- e58f2dc: Stream signed-URL downloads to disk instead of buffering them in memory. Before this change, the CLI held the whole file in memory and briefly needed about twice the file size, so a multi-gigabyte asset could exceed the memory limit of a small CI container. The download now writes each chunk to a `.part` file and renames it into place when the download completes, so peak memory stays near one chunk for any file size. A pull of a 1.4 GB asset now peaks at about 290 MB of memory instead of 3.3 GB. A failed download removes the partial file, and slow disk writes do not count toward the 30-second stall timeout.

## 1.7.4

### Patch Changes

- 837d79e: Use `QAWOLF_ENVIRONMENT` as the default for generated public API `--environment-id` options. Pass `QAWOLF_AI_TASK_ID` to the public `run create` API input when the generated `--ai-task-id` option is available. Explicit flags take precedence over the environment.
- 80e3be3: Show the server's reason when a public API call fails, instead of only an HTTP
  status. A rejected request now prints why it was rejected without needing
  `--verbose`.
- fc8b048: Skip `runner.performAction` in the generated public API commands. An upcoming `@qawolf/api-contracts` version adds this contract, and its action-union input has no flag form; without the skip, upgrading the dependency would make command generation throw while the program is built, breaking every command. The verb will get a hand-written command instead.

## 1.7.3

### Patch Changes

- 1f57b57: Align browser install and doctor with the pinned playwright runtime. The CLI shipped an unused `@playwright/test` dependency, and user projects can install their own copy at any version. Both packages declare a `playwright` bin, and either can win the `node_modules/.bin/playwright` shim. When the shim belongs to a different version than the pinned `playwright`, `install browsers` downloads browser builds for the wrong playwright version. The flow runtime imports the `playwright` module, so it could not launch the installed builds. This change removes the `@playwright/test` dependency. `install browsers`, `doctor`, and runtime-dir validation now run the `playwright` package's own `cli.js` through the CLI's runtime, so the installed builds always match the runtime. `doctor` now also fails with a clear message when the installed playwright version differs from the pinned runtime version.
- 563dbd7: Make `init` repair an existing package.json so the scaffolded flow can load. The scaffolded flow and config are ES modules. Node reads their module format from the nearest package.json `type` field. Before this change, `init` only added the `test:e2e` script to an existing package.json. It did not set `"type": "module"` and did not add the `@qawolf/flows` dependency, so the example flow failed to load. Current npm writes `"type": "commonjs"` into every `npm init -y` package.json, so an explicit value does not signal author intent. `init` now offers three changes in one prompt: add the `test:e2e` script, set `"type": "module"`, and add the `@qawolf/flows` dependency. It applies the missing ones and skips the rest. It prints a warning after it changes an explicit `type` value, because that changes how every `.js` file in the package loads. Run `init` again on a half-configured project to repair it; the old code stopped at the first existing script.
- 163f6aa: Show flow failure detail in json output. Before this change, a failed `flows run` printed only `{"type":"error","title":"N flow(s) failed"}` in json mode. The CLI also selects json mode in CI and when stdout is piped. The failure message and stack only reached disk through the `--junit` report. The final error event now includes a `body` field. The `body` field contains the message and the cause stack for each failed flow. Human and agent modes do not change. They already show the failure detail inline.

## 1.7.2

### Patch Changes

- 7eb3322: Resolve environment aliases before flows commands use them. `flows pull --env <alias>` and `flows run --env <alias>` failed with an HTTP 400 because the CLI sent the alias to an endpoint that requires an environment id. The CLI now resolves an explicit `--env` value, and a `QAWOLF_ENVIRONMENT` value, through the `environment.get` public API. That endpoint accepts an id or an alias and returns the canonical id. Only the id goes to later requests, so `--env <alias>` and `--env <id>` now write to the same `.qawolf/<id>/` cache directory. When the resolution fails, the error names the environment value and tells you that aliases require a team API key.

## 1.7.1

### Patch Changes

- daf62a1: Correct the agent skill to use `QAWOLF_ENVIRONMENT`, matching the environment variable consumed by CLI flow commands.
- 1a4558f: Improve the bundled agent skill with reusable environment selection, result reuse, and safe write guidance, and regenerate command documentation from `@qawolf/api-contracts` 0.22.0.

## 1.7.0

### Minor Changes

- cb5d34e: Upgrade Playwright from 1.58.2 to 1.62.0

### Patch Changes

- 1b2234d: Document cross-harness Agent Skill installation and declare the CLI runtime requirement in the portable skill metadata.

## 1.6.0

### Minor Changes

- e8acd95: `qawolf auth whoami` now works with organization and user API keys, not just team keys. With an organization key it shows the organization; with a user key it shows the signed-in user (email) and their organization. Previously any non-team key failed with "Could not verify API key: unexpected response format".

### Patch Changes

- cb561d7: Teach agents to load the QA Wolf CLI skill for environment-variable and other public API tasks, and document how to use the current environment id.

## 1.5.0

### Minor Changes

- 3bc67bf: `flows pull` and `flows list --remote` no longer require `--env`. When the flag is omitted, the CLI reads `QAWOLF_ENVIRONMENT`, and in an interactive terminal it otherwise lists the team's environments and prompts for a pick — auto-selecting when only one exists. Teams with both static and preview (PR) environments first pick a kind, so ephemeral PR environments don't drown out the static ones. Non-interactive runs without a flag or env var still fail with a clear error, so CI and agent behavior stays deterministic.

  The `@qawolf/api-contracts` bump to 0.14.0 also adds three generated commands: `environment find`, `environment setVariable`, and `flow addTag`.

- 9e1a5c5: The CLI now checks the npm registry for a newer published version while a command runs. After the command completes, the CLI shows an update notice one time for each new version. Human mode shows a styled note. Agent mode writes plain text to stderr. JSON mode writes a note diagnostic to stderr and does not change stdout. Set QAWOLF_NO_UPDATE_CHECK=1 to disable the check.

## 1.4.2

### Patch Changes

- f759778: Fix Windows runs failing with "Could not load @qawolf/testkit ... Received protocol 'c:'". The Node ESM loader requires file:// URLs for absolute paths on win32, so the testkit, Playwright, and emails loaders now convert resolved paths before dynamic import.

## 1.4.1

### Patch Changes

- 5d43046: A request that runs out of time now says it timed out and how long it waited, instead of reporting an unreachable host and sending you to check your network and `QAWOLF_HOST_URL`.

  Behind that, a call can now carry its own deadline rather than sharing one fifteen-second limit with everything else. Nothing changes for calls the platform answers from its database, which is all of them today; the endpoints whose work genuinely takes longer can ask for the time they need.

- ba45b94: Stage flow files correctly on Windows. Flow discovery returned forward-slash paths from the glob, while the rest of the CLI builds paths with `node:path` and gets backslashes. The staging step compared the two, never matched, and returned the original source path. `qawolf flows run` then executed flows from the project tree instead of the prepared run directory, so a flow resolved whatever Playwright the project had installed rather than the pinned executor, and a flow importing `#playwright` failed. Flow discovery now returns one canonical path form.
- e7cf799: Find Playwright and Appium correctly on Windows. The CLI accepted two shim names: the `.cmd` wrapper npm writes, and the extension-less POSIX script. It missed the `.exe` shim `bun install` writes, so `qawolf doctor` reported Playwright as missing, and `qawolf flows run` and `qawolf install browsers` failed on a project installed with bun. It also counted the extension-less script as usable, which Windows cannot launch — `CreateProcess` reports `ENOENT` for a path with no executable extension, even when the file is present. `qawolf doctor` then reported Playwright as installed, and `qawolf flows run` failed with an error naming a file the user can see on disk. Both bugs also gated the pinned-dependency check, so the CLI either reinstalled its runtime on every run or read an unusable directory as fully installed. `appium` carried the same names and the same two bugs, which broke Android flows and `qawolf install android`. The CLI now looks only for the `.cmd` and `.exe` shims on Windows. A project whose `node_modules/.bin` holds only the extension-less shim is now rejected, and the CLI installs its managed runtime instead. That affects a tree installed on Linux or macOS and then used from Windows, through a bind mount, a copied directory, or WSL. A project installed on Windows by npm or bun is unaffected.
- e7cf799: Fix `ENOENT` when the CLI spawns npm, Appium, or the Android SDK tools on Windows. `qawolf flows run` failed while preparing the environment. `qawolf doctor` reported npm and `appium` as not installed, even though both worked in the same shell. `qawolf install android` could not reach `sdkmanager` or `avdmanager`. Windows ships these tools as `.cmd` or `.bat` wrappers and ships no `.exe` alternative. Node's process spawn cannot execute a batch file directly. The CLI now names the wrapper file and runs it through `cmd.exe /d /s /c` with quoted arguments. The `adb` and `emulator` paths built from `ANDROID_HOME` now name the `.exe` suffix directly instead of relying on the spawn path search. Running the CLI inside WSL is unaffected, because it reports itself as Linux and carries POSIX tools.

## 1.4.0

### Minor Changes

- 4a0ac77: Update `@qawolf/api-contracts` to 0.11.0, expanding the generated command surface: `automate`, `environment create|get|listVariableNames`, `issue create|find|get`, `run find|get`, and `tag create` join the existing `run create` and `flows list --remote`.

  Contract inputs expressed as intersections (`run.create`, which now selects flows by id and/or tag) or discriminated unions (`issue.create`, bug vs coverage request) are now mapped to flags: intersection members merge into one flag set, and a union's literal discriminator becomes a required flag (`--type`, documented as "One of: bug, coverageRequest") with branch-specific fields optional. Validation still runs against the real contract schema before any network call, so branch rules and cross-field constraints keep their precise error messages.

- c269262: Add `--no-browser-deps` to `flows run`, `install`, and `install browsers`. On Linux the CLI runs `playwright install --with-deps`, whose OS dependency step shells out to `apt-get` and needs root — on non-root machines without sudo it hangs or fails at a `su` prompt (`playwright install chromium failed: Password:`) even when every system library is already installed. The new flag skips that step and only installs the browsers themselves, so non-root environments with preinstalled system libraries (for example CI images baked with `playwright install-deps`, or a shared `PLAYWRIGHT_BROWSERS_PATH` cache) can run web flows. Default behavior is unchanged; if libraries are missing at launch, Playwright reports the exact packages to install.

## 1.3.2

### Patch Changes

- d55f6ab: Fix `ERR_MODULE_NOT_FOUND: Cannot find package '@qawolf/flows'` when a project dependency (such as `@qawolf/pom`) peer-depends on a pinned runtime package. The per-run install skips peer dependencies (`--legacy-peer-deps`) and the pinned packages were only resolvable from staged flow files, not from installed project dependencies. The outer hop now links every pinned package alongside the installed dependencies, so project packages resolve the same pinned instance the executor uses. Also bumps the pinned `@qawolf/flows` to 0.1.4 and pins its new peer `expect-webdriverio`.
- 7a2f1d1: Record video, HAR, and trace artifacts for browser contexts that flows create themselves via `browser.newContext()` — previously only the context `launch()` returned was recorded, so flows using helpers that build their own context produced empty artifacts. Each context now writes to its own file (`<flow>.har`, `<flow>-2.har`, …).

## 1.3.1

### Patch Changes

- ac2d20d: Allow `QAWOLF_HOST_URL` to target a custom QA Wolf deployment host.

## 1.3.0

### Minor Changes

- 77ba95c: `flows list --remote` is now environment-scoped via the QA Wolf public API: pass `--env <env>` (now required with `--remote`) and optionally `--include-drafts` to include draft flows. JSON output now emits `flowId` instead of `id` for each flow.

### Patch Changes

- db51021: Fix a crash in the exit path when a command fails before the log file opens (a "sonic boom is not ready yet" stack trace printed after the error message). The log fd now opens eagerly at creation while writes stay asynchronous.
- 8f603dd: Skip public-API command generation for contracts served by hand-written commands, so a future `flow.list` contract does not mint a duplicate of `qawolf flows list --remote`.

## 1.2.0

### Minor Changes

- c2e13b2: Support Node 20. The `engines.node` floor is lowered to `>=20.19.0`, and on Node
  versions without native TypeScript support (Node 20, and Node 22.15–22.17) flows
  are now loaded through the `@oxc-node/core` ESM loader, which transpiles and
  resolves TypeScript at runtime. Bun and Node 22.18+ are unaffected. A CI matrix
  smoke-tests the published bundle on Node 20, 22, 24, and Bun.

  Note: the `@qawolf/*` platform packages currently declare `engines.node >=22.22.0`,
  so installing on Node 20 prints `EBADENGINE` warnings. They are verified to run on
  Node 20.19, and the warnings are non-fatal unless `engine-strict` is enabled.

### Patch Changes

- cae4b3d: Provide shared local flow runtime dependencies for email inboxes and environment variable persistence across web and Android flows.
- f69f2de: Fix `ERR_MODULE_NOT_FOUND` for correctly declared flow dependencies: dependency discovery now validates an ancestor `node_modules` before reusing it, and falls back to installing the project's declared deps when none satisfies them (reported as `Installing N project dependencies…`).

## 1.1.0

### Minor Changes

- 38f4903: Resolve flow runtime dependencies through a layered, project-isolated `node_modules` so flows run correctly in monorepos, single-package projects, and empty directories across both the Node and compiled-binary channels. The CLI-owned executor is always pinned and never pollutes or is shadowed by the surrounding project, while the flow's own declared dependencies still resolve. Adds `qawolf install clear` to wipe the managed runtime cache.

### Patch Changes

- 2d98dc9: Exit `flows run` deterministically once the run completes. The flow runtime can launch browser processes (e.g. a channel-launched Google Chrome) whose CDP sockets and timers keep Node's event loop alive after teardown, so the CLI previously printed its results and then hung indefinitely. The process now flushes stdout/stderr and exits with the run's exit code (1 on flow failure, 0 on pass) as soon as the command resolves, with a backstop in case a stream stalls.
- 5a81d70: Resolve the `#playwright` subpath import when running flows in the isolated managed runtime. QA Wolf flow bundles import Playwright through a Node.js `imports` alias (`#playwright`), but the pulled bundle's `package.json` omits the `imports` field, so the staged `exec/package.json` could not resolve it and flows failed with `ERR_PACKAGE_IMPORT_NOT_DEFINED`. The CLI now merges the `#playwright` alias into the staged `exec/package.json`, pointing it at the pinned Playwright resolved through the inner-hop `node_modules` symlink — fixing both the Node import path and the compiled-binary bundle path.
- 621f5d4: Resolve flow imports whose specifier uses a `.ts` extension but ships as `.js` (and vice versa). Platform-generated bundles often import sibling utilities as `.ts` while the file on disk is `.js`; native Node ESM resolves extensions literally and throws `ERR_MODULE_NOT_FOUND`. A synchronous `module.registerHooks` resolve hook now transparently retries the sibling source extension (`.ts`↔`.js`, `.mts`↔`.mjs`, `.cts`↔`.cjs`) only on resolution failure — literal matches always win and nothing is rewritten on disk. Raises the Node engine floor to `>=22.15.0`, the release that introduced synchronous hooks.

## 1.0.1

### Patch Changes

- 99e891c: Change the default `flows run` output directory from `qawolf-output` to `.qawolf/output`, so run artifacts (videos, traces, HAR) land under the `.qawolf/` directory that `qawolf init` gitignores. Pass `--output-dir` to override.
- f58d9cd: Save HAR and trace artifacts reliably from `flows run`. HAR (and video) could be silently dropped because contexts and browsers were closed concurrently, racing Playwright's artifact flush; contexts now close first. The `--trace` flag is now wired end-to-end and writes a Playwright trace to `<output-dir>/trace/<flow>.zip`, honoring `on`, `off`, and `retain-on-failure`.
- 3b4fdb7: Normalize the `bin` entry to `dist/cli.js` so npm no longer rewrites it (with a publish warning) when publishing.
- 238d11a: Round-trip environment variables whose keys are not POSIX shell identifiers (e.g. OTP URIs keyed by email) when running flows locally, instead of failing or dropping them.
- 51e8fc3: Wire `flows run --timeout` into the web flow expect timeout. Previously the flag only set Playwright's per-action timeout, so assertion failures still waited the hardcoded 30s default; it now applies to actions and assertions alike.

## 1.0.0

### Major Changes

- 9b946e0: Initial public release of the QA Wolf CLI — run QA Wolf flows from your terminal or CI.

  Highlights:
  - `qawolf auth login` — authenticate with QA Wolf (or set `QAWOLF_API_KEY` in CI)
  - `qawolf flows run --env <env-id>` — pull and run your team's flows locally
  - `qawolf flows pull` — refresh the local flow cache
  - `qawolf run create --environment-id <env-id>` — trigger a run of your flows on the QA Wolf platform
  - `qawolf install` — install runtime dependencies (browsers, Android tooling)
  - `qawolf init` — scaffold a local-only project
  - `qawolf doctor` — diagnose setup problems

  Install with `npm install -g @qawolf/cli` (Node 22+), try it with `npx @qawolf/cli --help`, or download a standalone binary for Linux, macOS, or Windows from GitHub Releases. Full documentation at [docs.qawolf.com](https://docs.qawolf.com).

### Minor Changes

- 61fa3f6: Add a contract-driven public API command layer: every contract published in
  `@qawolf/api-contracts` automatically becomes a `qawolf <namespace>
<action>` command, starting with `qawolf run create`.
- 03817c8: Add the `qawolf-cli` Agent Skill (`skills/qawolf-cli/SKILL.md`): lean, task-first guidance for coding agents — auth, output modes, read/write safety, and a command index that delegates flag reference to `qawolf <command> --help`. The `skills/` directory ships in the npm package.

### Patch Changes

- d7ea923: Agent mode (`--agent`) now emits structured results as JSON on stdout (human-readable progress stays on stderr).
- 5905699: Exit with code 3 (auth) instead of 1 when the API key is missing or invalid, and clean up `--help` output: remove an internal note from the `--trace` flag description and give the `run` command group a curated description.
- 9cbd6c2: Harden tar extraction in `flows pull` to reject archive entries with an unknown size, and restore flow-discovery and runner logging in `flows run --env` mode.
