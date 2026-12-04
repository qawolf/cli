---
"@qawolf/cli": patch
---

The `qawolf runner exec` help now says that with `--file`, on a runner that supports it, a name the snippet uses without importing it resolves to what that file imports, in its import order, the way it would in lines selected from that file. Where two sent files export the same name, importing the one meant works on every runner.
