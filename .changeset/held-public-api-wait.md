---
"@qawolf/cli": patch
---

`qawolf run get --wait-seconds` and `qawolf activity wait --wait-seconds` wait out the hold they ask for, up to 45 seconds, instead of timing out after 15.
