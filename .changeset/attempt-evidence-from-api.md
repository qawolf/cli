---
"@qawolf/cli": minor
---

`qawolf attempt investigate` and `qawolf attempt inspect` now read an attempt's evidence from QA Wolf's `attempt.investigate` and `attempt.inspect` API instead of downloading the whole trace and parsing it on your machine, so they print exactly what the QA Wolf MCP tools return.

- `attempt inspect --screenshot` prints the saved image's real pixel `width` and `height` and the page size under `viewport`. Before, it printed the page size as the image size, so an 800x450 trace frame read as 1280x720 and boxes drawn from that size landed too high. A snapshot's `nearestScreenshot` reports the page size under `viewport` too.
- `attempt investigate` prints the attempt, its evidence, its failures, and its flow and run IDs. It no longer repeats `qawolf attempt get`'s run and flow status, retry position, artifact status, and timestamps; read those with `qawolf attempt get`.
- Flag mistakes are reported with the API's own wording, such as "method does not apply to console".
- Upgrades `@qawolf/api-contracts` to `0.166.0`, which also adds the generated `qawolf loop`, `qawolf feature` and two `qawolf deployment` read commands.
