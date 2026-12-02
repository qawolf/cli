---
"@qawolf/cli": minor
---

Upgrade `@qawolf/api-contracts` to `0.166.0`.

- `qawolf loop` manages loops, the new name for triggers. The `qawolf trigger` commands are deprecated.
- `qawolf feature find` and `qawolf feature get` read the workspace's feature map.
- `qawolf deployment findLastDeployedCommit` and `qawolf deployment listLoopEvaluations` are new.
- A deployment trigger or loop refuses `--environment-id`, which used to be dropped and left it firing for every environment. Use `--environment-ids` or `--environment-pattern`.
