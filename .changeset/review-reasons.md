---
"@qawolf/cli": minor
---

QA Wolf Code Review now says when the agent's key is the problem. The summary tells you that the secret, such as `OPENAI_API_KEY`, is missing or that its key was refused. Before, it only said that the review left no result. When GitHub refuses a request, the log also has GitHub's full reason. To get this in a workflow that you already have, run `qawolf review init` again. If you edited that workflow, `init` doesn't change it. Delete the file, run `init` with the options you used before, such as `--environment`, and add your edits again. The label `review lesson` now has a description.
