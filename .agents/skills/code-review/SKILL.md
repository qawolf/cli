---
name: code-review
description: What QA Wolf Code Review checks in this repository, what it leaves alone, and which pull requests need a person.
metadata:
  agent: "codex"
  model: "gpt-6.2-sol"
  reasoning: "medium"
  always-slow: "src/commands/auth/ src/domains/auth/ src/domains/gitCredential/ src/shell/workos/ src/core/review/ src/domains/review/ /package.json"
  auto-fix: "fast"
  auto-merge: "off"
  comments: "bugs"
  skip: "qa-wolf-ci-main[bot]:changeset-release/*"
---

# Code review

The review reads this file from the default branch. Add one plain line under a heading; it applies once merged. Paths in `always-slow` at the top are Slow whatever the agent thinks, written like lines of CODEOWNERS.

`auto-fix` at the top says which pull requests get their blocking findings fixed without anyone asking: `fast` is only the Fast lane, `all` is the Slow lane too, and `off` is none. Whatever it says, someone who can push can reply to a finding and ask for its fix.

`auto-merge` at the top says which pull requests merge by themselves once every required check and approval is in: `fast` is only the Fast lane, `all` is the Slow lane too, after a person approves, and `off` is none. Whoever opened a pull request can always turn on GitHub's own auto-merge.

`comments` at the top says what is worth a comment: `bugs` is every real bug that does noticeable harm, and a rare one only when the harm is serious, `blocking` is only what has to be fixed before the merge, and `all` adds nitpicks, such as style and naming. A nitpick never blocks a merge.

`agent`, `model` and `reasoning` at the top say who reviews. `agent` is `codex`, `claude` or `cursor`, and each reads its own secret: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` or `CURSOR_API_KEY`. `reasoning` is a level the agent knows, such as `high`. `default` leaves the choice to the agent, and Cursor takes only that.

## Check

- The rules in `AGENTS.md`, `CLAUDE.md` and `CONTRIBUTING.md`.
- The CLI stays a thin client. Business logic belongs in the platform API.
- A hand-written command for a public API contract is listed in `handWrittenContractNames` in `src/commands/publicApi/index.ts`.
- Bad input is refused before an upload, a runner launch or a config change, not after it.
- A change to what a command prints works in the table, `--agent` and `--json` output.
- Help text, `README.md`, `src/commands/runner/guides/` and `src/commands/qawolfCliSkill.template.md` say what the code does.
- Exit codes follow `docs/exit-codes.md`. Input that the platform refuses is not a network error.
- Removing a flag or a `--json` field needs a major bump in its `.changeset` note.
- A `.changeset` note lists only what this pull request changes.
- A test file that uses `spyOn` restores it in `afterEach`.
- A test does not depend on `QAWOLF_` variables set in the developer's shell.

## Don't flag

- Style that Oxlint and oxfmt already cover.

## Always Slow

- `src/commands/auth/`, `src/domains/auth/`: sign-in and access.
- `src/domains/gitCredential/`: changes the person's git config and hands git their sign-in.
- `src/shell/workos/`: requests and refreshes sign-in tokens.
- `src/core/review/`, `src/domains/review/`: decides what the reviewer approves and merges for every repository that uses it.
- `/package.json`: a new version on `main` publishes the CLI.

## Always Fast

- `docs/`: notes for maintainers, easy to fix later.
- `/CONTRIBUTING.md`, `/CODE_OF_CONDUCT.md`: text for people, with no effect on the CLI.
