---
"@qawolf/cli": patch
---

Commands that take `--wait-seconds`, such as `qawolf run get` and `qawolf activity wait`, wait out the hold the platform grants, up to 45 seconds, instead of timing out after 15.
