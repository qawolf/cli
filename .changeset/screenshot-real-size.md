---
"@qawolf/cli": patch
---

`qawolf attempt inspect --screenshot` now prints the saved image's real pixel `width` and `height`, read from the JPEG, and moves the page's viewport size to `viewport`. Before, it printed the viewport as the image size, so a 800x450 trace frame read as 1280x720 and boxes drawn from that size landed too high. A snapshot's `nearestScreenshot` likewise reports the viewport under `viewport`.
