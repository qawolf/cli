---
"@qawolf/cli": minor
---

`qawolf review` reads what other people and review tools already said on the pull request, and no longer posts the same problem again. When it finds the same blocking problem, it says so once in their thread, and its check stays red until the problem is fixed or answered. For a suggestion it only adds a 👍. It also stays silent on a reply that needs no answer, such as "thanks", and it knows its own open findings again after its summary was deleted.
