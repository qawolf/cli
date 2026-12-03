---
"@qawolf/cli": patch
---

`qawolf runner exec` now sends the project files a snippet imports, and everything they import, with or without `--file`. Before, only the `--file` file and its imports were sent, so a snippet doing `await import("./lib/pages.ts")` asked the runner for a file it was never given. The help now says `--file` sends that file and what it imports, rather than running the snippet in that file's scope, and that snippet imports resolve from `src/`.
