---
"@qawolf/cli": patch
---

QA Wolf Code Review no longer repeats itself on a pull request. After the first review, each push gets a review of only what it changed, also when it is a large one or brings in the base branch. Findings that someone already fixed or answered don't come back in other words.
