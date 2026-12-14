---
"@qawolf/cli": minor
---

Adds `qawolf file upload <paths...> [--folder <folder>]`, which uploads files and folders into team storage in one step. A folder keeps its name and the paths of its files. Updates `@qawolf/api-contracts` to 0.218.0, which adds the generated `qawolf file list` and `qawolf file delete`.

The same update removes `qawolf suggestion find`, `suggestion get`, `suggestion decide`, `promotion askQuestion` and `promotion reportDecision`, which the QA Wolf API no longer serves.
