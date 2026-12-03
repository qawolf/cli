---
"@qawolf/cli": patch
---

`runner act keypress --keys` accepts Playwright-style chords such as `Control+A`, pressing them as the same keys as `--keys Control A`, instead of sending the chord as one key the runner refuses.
