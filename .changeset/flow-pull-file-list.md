---
"@qawolf/cli": patch
---

`qawolf flows pull` now lists team storage with the public `file.list` and downloads 4 files at a time, signing each with `file.requestDownload` just before it starts. A file whose size and upload time are unchanged is reused without a download, also from a pull by an earlier version. The pull no longer copies QA Wolf's own folders `_ai_`, `_recordingEdits_`, `_sessionRunArtifacts_`, `feature-map` and `loops`, and skips files whose names hold control characters.
