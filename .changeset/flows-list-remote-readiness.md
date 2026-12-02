---
"@qawolf/cli": patch
---

`qawolf --json flows list --remote` includes each flow's `readiness` (`draft` or `active`), and the table `flows list --remote` prints (including with `--agent`) gains a `readiness` column whenever the listing has a draft.
