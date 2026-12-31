---
"@qawolf/cli": patch
---

QA Wolf Code Review now requests GitHub team reviewers through the QA Wolf backend so team requests succeed when QA Wolf Code is installed, without exposing an organization-wide `members: read` token to workflow runs.
