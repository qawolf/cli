---
"@qawolf/cli": patch
---

A flow whose `target` is a list with one entry, such as `target: ["Web - Firefox"]`, now counts as that one target, as it does on QA Wolf: `qawolf flows run` runs it on that target instead of skipping it, `qawolf flows list` names it without a ` · <target>` suffix, `qawolf install` installs its browser or emulator, and `qawolf doctor` checks for its emulator.
