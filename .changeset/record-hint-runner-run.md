---
"@qawolf/cli": patch
---

`qawolf runner record start` on a mobile, Windows, or Mac runner whose device is not yet claimed now points to `qawolf runner run` instead of running code, since a snippet cannot claim the device.
