---
"@qawolf/cli": patch
---

`qawolf runner exec` on a runner that has not run a flow since it launched or relaunched now says so and points to `qawolf runner run`, instead of failing with only `The snippet threw: Error: inputValidationError.`
