---
"@qawolf/cli": minor
---

`qawolf attempt investigate` and `qawolf attempt inspect` now read an attempt's evidence from QA Wolf's `attempt.investigate` and `attempt.inspect` API instead of downloading the whole trace and parsing it on your machine, so they print exactly what the QA Wolf MCP tools return.

- `attempt inspect --screenshot` prints the saved image's real pixel `width` and `height` and the page size under `viewport`. Before, it printed the page size as the image size, so an 800x450 trace frame read as 1280x720 and boxes drawn from that size landed too high. A snapshot's `nearestScreenshot` reports the page size under `viewport` too.
- `attempt investigate --json` keeps every field it printed before, including `retryContext`, `flowStatus`, `runStatus`, `artifactStatus`, and the attempt's timestamps, which it now reads with `attempt.get` alongside the evidence. A manual attempt now also prints `failures`.
- Flag mistakes are reported with the API's own wording, such as "method does not apply to console".
- Upgrades `@qawolf/api-contracts` to `0.166.0`, which also adds the generated `qawolf loop`, `qawolf feature` and two `qawolf deployment` read commands.
