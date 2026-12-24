---
"@qawolf/cli": minor
---

`qawolf review` can leave pull requests alone. Name who opens them in `skip` at the top of the review skill, such as `renovate[bot]`, or `release-bot:release/*` for only those branches. They get a skipped check, which a required check accepts. `qawolf review init` fills in the bot that opens your Changesets or Release Please pull requests. It also takes `--reasoning`, and `--environment` for a key that is in a GitHub environment, and it names the QA Wolf app that you really have. In a terminal, `init` asks about each step that is left on GitHub and does the ones you say yes to: the key, "Allow auto-merge", the environment and, once the setup is merged, the required check. For an agent, `--finish` does them after your yes, except the key. The review leaves out two more kinds of comments: a harmless difference that lasts only while a deploy runs, and work whose cost nobody would notice.
