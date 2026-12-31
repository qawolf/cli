---
"@qawolf/cli": patch
---

QA Wolf Code Review now selects calibrated prompt rules based on the configured model. Claude models use recall-preserving rules with root-cause deduplication, Astra uses serious-harm OpenAI rules, and Sol and other models keep the precision-focused universal prompt.
