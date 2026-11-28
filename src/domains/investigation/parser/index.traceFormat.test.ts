import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import JSZip from "jszip";

import { inspectScreenshot } from "./index.js";
import { parsePlaywrightTraceArchive } from "./trace/playwrightTrace.js";

async function firstScreenshotId(trace: Uint8Array): Promise<string> {
  const parsed = await parsePlaywrightTraceArchive(Buffer.from(trace));
  if (!("trace" in parsed)) throw new Error("Expected a readable trace");
  const [stream] = parsed.trace.streams;
  const index =
    stream?.events.findIndex((event) => event.type === "screencast-frame") ??
    -1;
  if (!stream || index < 0) throw new Error("Expected a screenshot");
  return `${stream.id}:screenshot:${index}`;
}

async function expectScreenshot(trace: Uint8Array) {
  const screenshot = await inspectScreenshot({
    artifacts: { trace: { bytes: trace, status: "available" } },
    attemptId: "attempt-1",
    flowId: "flow-1",
    runId: "run-1",
    screenshotId: await firstScreenshotId(trace),
  });
  const jpeg = Buffer.from(screenshot.binary!.bytesBase64, "base64");

  expect(screenshot["status"]).toBe("available");
  expect([...jpeg.subarray(0, 2)]).toEqual([0xff, 0xd8]);
}

function playwright164Trace() {
  return readFile(join(import.meta.dir, "playwright-1.64.1-trace.fixture.zip"));
}

async function legacyTrace() {
  const playwright164 = await JSZip.loadAsync(await playwright164Trace());
  const zip = new JSZip();
  zip.file(
    "trace.trace",
    [
      { type: "context-options" },
      {
        callId: "call@1",
        class: "Frame",
        method: "click",
        startTime: 1,
        type: "before",
      },
      {
        snapshot: {
          callId: "call@1",
          frameId: "frame-1",
          frameUrl: "https://app.test/",
          html: ["HTML", {}, ["BODY", {}, ["BUTTON", {}, "Save"]]],
          isMainFrame: true,
          pageId: "page-1",
          snapshotName: "after@call@1",
          timestamp: 2,
        },
        type: "frame-snapshot",
      },
      {
        height: 48,
        pageId: "page-1",
        sha1: "frame.jpeg",
        timestamp: 2,
        type: "screencast-frame",
        width: 64,
      },
      { callId: "call@1", endTime: 3, type: "after" },
    ]
      .map((event) => JSON.stringify(event))
      .join("\n") + "\n",
  );
  const frameName = Object.keys(playwright164.files).find((name) =>
    name.startsWith("screencast/"),
  );
  zip.file(
    "resources/frame.jpeg",
    await playwright164.file(frameName!)!.async("uint8array"),
  );
  return zip.generateAsync({ type: "uint8array" });
}

describe("investigation trace formats", () => {
  it("finds screenshots in a Playwright 1.64 trace", async () => {
    await expectScreenshot(await playwright164Trace());
  });

  it("finds screenshots in a trace from before Playwright 1.64", async () => {
    await expectScreenshot(await legacyTrace());
  });
});
