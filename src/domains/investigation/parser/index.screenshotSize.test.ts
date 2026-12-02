import { describe, expect, it } from "bun:test";

import JSZip from "jszip";

import type { InvestigationRequest } from "~/domains/investigation/types.js";

import { investigate } from "./index.js";

const jpegHeaderOf = ({ height, width }: { height: number; width: number }) =>
  Buffer.from([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x0b,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x01,
    0x01,
    0x11,
    0x00,
    0xff,
    0xd9,
  ]);

async function traceWithOneFrame({ frame }: { frame: Buffer }) {
  const zip = new JSZip();
  zip.file(
    "trace.trace",
    [
      { type: "context-options" },
      {
        snapshot: {
          frameId: "frame-1",
          frameUrl: "https://app.test/",
          html: ["HTML", {}, ["BODY", {}, ["BUTTON", {}, "Save"]]],
          isMainFrame: true,
          pageId: "page@1",
          snapshotName: "after@call@1",
          timestamp: 10,
        },
        type: "frame-snapshot",
      },
      {
        height: 720,
        pageId: "page@1",
        sha1: "frame-sha1",
        timestamp: 10,
        type: "screencast-frame",
        width: 1280,
      },
    ]
      .map((event) => JSON.stringify(event))
      .join("\n") + "\n",
  );
  zip.file("resources/frame-sha1", frame);
  return zip.generateAsync({ type: "uint8array" });
}

async function inspectTrace({
  inspect,
  trace,
}: {
  inspect: NonNullable<InvestigationRequest["inspect"]>;
  trace: Uint8Array;
}) {
  return investigate({
    artifacts: {
      logs: { status: "not-captured" },
      trace: { bytes: trace, offset: 0, status: "available" },
    },
    attempt: { attemptId: "attempt-1", status: "failed" },
    flowId: "flow-1",
    inspect,
    mode: "inspect",
    runId: "run-1",
  });
}

async function screenshotOf({ frame }: { frame: Buffer }) {
  return inspectTrace({
    inspect: {
      format: "text",
      limit: 20,
      screenshotId: "trace.trace#0:screenshot:2",
      type: "screenshot",
    },
    trace: await traceWithOneFrame({ frame }),
  });
}

describe("attempt inspect screenshot size", () => {
  it("reports the saved image's own size apart from the page's viewport", async () => {
    const result = await screenshotOf({
      frame: jpegHeaderOf({ height: 450, width: 800 }),
    });

    expect(result).toMatchObject({
      screenshot: {
        height: 450,
        viewport: { height: 720, width: 1280 },
        width: 800,
      },
      status: "available",
    });
  });

  it("reports only the viewport when the saved image's size can't be read", async () => {
    const result = await screenshotOf({ frame: Buffer.from("not a jpeg") });

    expect(result).toMatchObject({
      screenshot: { viewport: { height: 720, width: 1280 } },
      status: "available",
    });
    expect(result).not.toHaveProperty("screenshot.width");
    expect(result).not.toHaveProperty("screenshot.height");
  });

  it("reports the nearest screenshot's viewport on a snapshot, not as its size", async () => {
    const trace = await traceWithOneFrame({
      frame: jpegHeaderOf({ height: 450, width: 800 }),
    });

    const snapshot = await inspectTrace({
      inspect: {
        format: "text",
        limit: 20,
        snapshotId: "trace.trace#0:snapshot:1",
        type: "snapshot",
      },
      trace,
    });

    expect(snapshot).toMatchObject({
      nearestScreenshot: {
        screenshot: { viewport: { height: 720, width: 1280 } },
      },
    });
    expect(snapshot).not.toHaveProperty("nearestScreenshot.screenshot.width");
    expect(snapshot).not.toHaveProperty("nearestScreenshot.screenshot.height");
  });
});
