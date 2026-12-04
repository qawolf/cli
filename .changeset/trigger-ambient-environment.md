---
"@qawolf/cli": patch
---

`qawolf trigger create`, `qawolf trigger update`, `qawolf loop create` and `qawolf loop update` no longer fill `QAWOLF_ENVIRONMENT` into a deployment or into an issue that starts an agent, since neither takes `environmentId`.
