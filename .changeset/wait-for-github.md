---
"@qawolf/cli": patch
---

`qawolf review` waits and tries again when GitHub asks it to slow down, so a review is no longer lost to a temporary limit. If the limit lasts too long, the error says to run the job again and no longer points at permissions.
