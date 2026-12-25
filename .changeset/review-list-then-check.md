---
"@qawolf/cli": minor
---

QA Wolf Code Review finds more bugs. It now lists every problem that it sees in a change first, and only then checks each one, so it no longer drops a real bug halfway through reading. It leaves a problem out only when it can name the line that prevents it. It also compares places that do the same job, and it reports a build or a test that the change breaks.
