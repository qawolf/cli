---
"@qawolf/cli": minor
---

Local runs use `@qawolf/flows` 0.5.0, `@qawolf/flow-targets` 2.2.0, `@qawolf/testkit` 2.0.1 and Playwright 1.64.1, the versions QA Wolf runs flows with. `qawolf init` writes `@qawolf/flows` 0.5.0, so flows that import `@qawolf/flows/desktop` or list several targets type-check locally. `qawolf flows run` still runs only web and Android flows with one target: it now warns "Target list flow skipped" for a flow that lists several targets instead of skipping it without a word.
