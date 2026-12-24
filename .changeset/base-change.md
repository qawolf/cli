---
"@qawolf/cli": patch
---

After a pull request gets another base branch, `qawolf review` puts its check back to "in progress" until the review against the new branch is done. Before, the old result still counted for a few minutes. This works with `--no-approve` too. Run `qawolf review init` again to get it.
