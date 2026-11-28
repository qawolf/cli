---
"@qawolf/cli": minor
---

`qawolf attempt investigate` and `qawolf attempt inspect --action`, `--network`, `--request`, `--snapshot`, `--console`, and `--log` ask QA Wolf instead of downloading and parsing the trace and logs, so attempts with a trace too large to download have answers too, and the answers match the QA Wolf MCP's. New cursor flags read the next page: `--before-request` for `--network`, `--after-evidence` for `--console`, and `--before-evidence` for `--log`. `--screenshot` still reads the downloaded trace.
