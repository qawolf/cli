---
"@qawolf/cli": patch
---

QA Wolf Code Review no longer blocks a pull request on files it doesn't change any more, for example after its base branch changed. A pull request that moves to another base branch and back also gets a new review.
