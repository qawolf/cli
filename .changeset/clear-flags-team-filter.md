---
"@qawolf/cli": minor
---

Adds `qawolf team update --no-is-default` and `--clear-label-ids`, `--clear-environment-labels-label-ids` and `--clear-labels` on `qawolf issueTracker chooseLinearNewIssueDefaults` and `chooseJiraNewIssueDefaults`, so a saved default team or label list can be removed. Adds `qawolf flows list --remote --team <teamId>` to list a team's flows; the JSON output now shows the team that owns each flow.
