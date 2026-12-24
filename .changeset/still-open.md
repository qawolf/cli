---
"@qawolf/cli": patch
---

When a push or a reply tries to settle a blocking finding and it is still open, `qawolf review` now says why in the thread, and opens the thread again if it was resolved. Before, only the summary listed it as open.
