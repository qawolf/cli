---
"@qawolf/cli": patch
---

`qawolf runner exec` now adds a hint to `The snippet threw: Error: inputValidationError.` when the runner's history shows no flow run since it launched or relaunched: a runner in that state answers this way when it cannot start the snippet's run, and running a flow with `qawolf runner run` clears it.
