---
"@qawolf/cli": patch
---

A flow whose `target` is a list with one entry, such as `target: ["Web - Firefox"]`, now counts as that one target, as it does on QA Wolf: `qawolf flows run` handles it like that target alone instead of skipping it as a list, `qawolf flows list` names it without a ` · <target>` suffix, `qawolf install` installs its browser or emulator, and `qawolf doctor` checks for its emulator.
