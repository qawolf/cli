---
"@qawolf/cli": minor
---

Adds `--no-is-paused`, `--no-action-investigate-failures` and `--clear-action-skills` to `qawolf loop update` and `qawolf trigger update`, `--no-skip-drafts` to `qawolf loop update` and `loop create`, and `--no-action-investigate-failures` to `qawolf loop create` and `trigger create`. An update can now resume a paused loop, stop failure investigation, remove a smart smoke action's skills, or include draft pull requests. When an update asks to resume and the loop stays paused because no person owns its AI, the command now fails and points to `qawolf loop takeOwnership`.
