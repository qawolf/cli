---
"@qawolf/cli": patch
---

`qawolf flows pull` now skips `_runnerRecordings_/` and `_mediaEdits_/` in team storage by default. This avoids downloading large recordings and edited media on each new machine.
