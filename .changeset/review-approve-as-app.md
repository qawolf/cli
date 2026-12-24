---
"@qawolf/cli": minor
---

QA Wolf Code Review approves Fast lane pull requests as the QA Wolf Code app, where that app is installed with write access to code. The repository no longer has to let every GitHub Actions workflow approve. Without the app it approves as `github-actions`, as before. A workflow with `--no-approve` still never approves, and its reviews no longer say that no reviewer is needed.
