---
"@qawolf/cli": patch
---

`qawolf trigger create` and `qawolf trigger update` no longer fill `QAWOLF_ENVIRONMENT` into an issue trigger that starts an agent, which refused it.
