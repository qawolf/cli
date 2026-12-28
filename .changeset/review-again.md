---
"@qawolf/cli": minor
---

Comment `@qawolf review again` on a pull request to start a new QA Wolf Code Review of all its changes. The bot answers right away and says where the result goes, or why there is no new review, such as on a closed pull request. Only people who can push to the repository can ask. Run `qawolf review init` again to add it to a workflow that you already have. `init` leaves a workflow that you edited as it is, so delete that file first, run `init` with the options you used before, such as `--environment <name>`, and put your edits back after.
