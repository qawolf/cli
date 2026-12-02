---
"@qawolf/cli": patch
---

`qawolf runner exec` now ships the project files a snippet imports, with or without `--file`, so `await import("./lib/pages.ts")` no longer fails with `Cannot find module` on a runner that has never run a flow. The help now says `--file` ships that file and what it imports, and that snippet imports resolve from `src/`.
