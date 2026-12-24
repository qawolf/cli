---
"@qawolf/cli": minor
---

`qawolf review` can leave pull requests alone. Name who opens them in `skip` at the top of the review skill, such as `renovate[bot]`, or `release-bot:release/*` for only those branches. They get a skipped check, which a required check accepts. `qawolf review init` fills in the bot that opens your Changesets or Release Please pull requests. It also takes `--reasoning`, and `--environment` for a key that is in a GitHub environment, and it names the QA Wolf app that you really have. The review leaves out two more kinds of comments: a harmless difference that lasts only while a deploy runs, and work whose cost nobody would notice.
