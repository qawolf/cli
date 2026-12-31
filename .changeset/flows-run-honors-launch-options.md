---
"@qawolf/cli": patch
---

`qawolf flows run` now gives a flow's browser the options the flow passes to `launch()`, as the QA Wolf runner does: `args`, `channel`, `proxy`, `env`, `timeout`, `executablePath`, `slowMo` and the context options such as `timezoneId`, `locale`, `viewport` and `permissions`. Before, a local run dropped them, so a flow that loads an extension or sets `--disable-blink-features=AutomationControlled` ran in a different browser than on the runner. The run's own `--headed`, `--executable-path`, non-zero `--slow-mo`, video and HAR settings still win.
