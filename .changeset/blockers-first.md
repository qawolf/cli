---
"@qawolf/cli": patch
---

QA Wolf Code Review costs less while a blocking finding is open. Each push first gets a short check of the open findings. When the last blocking finding is settled, the review looks at everything that is new, and it passes only after that.
