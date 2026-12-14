---
"@qawolf/cli": patch
---

`qawolf flows pull` now lists team storage with the public `file.list` and signs each download with `file.requestDownload` just before it starts. A file whose size and upload time are unchanged is reused without a download, also from a pull by an earlier version.
