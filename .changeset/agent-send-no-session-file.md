---
"@qawolf/cli": minor
---

`qawolf agent send` no longer writes `.qawolf/agent.json`. `qawolf agent get` now needs a session: pass its ID, or set `QAWOLF_SESSION_ID`. Before, a bare `agent get` read the last session started from the directory, which was the wrong one when several were running.
