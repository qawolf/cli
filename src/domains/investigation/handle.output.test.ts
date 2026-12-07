import { describe, expect, it } from "bun:test";

import { answer, evidenceServer } from "./evidenceServer.testUtils.js";
import { handleInvestigationInspect } from "./handle.js";

const attemptId = "b29516f0-3c1d-4535-97d0-d74b115ada38";
const screenshotId = "0-trace.trace#0:screenshot:2768";
const snapshotId = "0-trace.trace#0:snapshot:2745";

const screenshotInspection = {
  attemptId,
  imageJpegBase64: Buffer.from("jpeg bytes").toString("base64"),
  screenshot: {
    height: 450,
    screenshotId,
    viewport: { height: 640, width: 900 },
    width: 633,
  },
  status: "available",
  type: "screenshot",
};

describe("attempt inspect output", () => {
  it("writes the screenshot QA Wolf sends and prints its size without the image", async () => {
    const { ctx, printed } = evidenceServer({
      replies: { "attempt.inspect": answer(screenshotInspection) },
    });
    await ctx.fs.mkdir("/out");

    const result = await handleInvestigationInspect(ctx, {
      attemptId,
      format: "text",
      outputFile: "/out/frame.jpeg",
      screenshotId,
      type: "screenshot",
    });

    expect(result).toBeUndefined();
    expect(await ctx.fs.readFile("/out/frame.jpeg")).toBe("jpeg bytes");
    const { imageJpegBase64: _image, ...described } = screenshotInspection;
    const [data, text] = printed();
    expect(data).toEqual({ ...described, outputFile: "/out/frame.jpeg" });
    expect(text).toEndWith("\nSaved jpeg: frame.jpeg");
    expect(text).not.toContain(screenshotInspection.imageJpegBase64);
  });

  it("prints a snapshot's html when no file is named", async () => {
    const html = "<!doctype html><p>safe</p>";
    const inspection = {
      attemptId,
      html,
      status: "available",
      type: "snapshot",
    };
    const { ctx, printed } = evidenceServer({
      replies: { "attempt.inspect": answer(inspection) },
    });

    await handleInvestigationInspect(ctx, {
      attemptId,
      format: "html",
      snapshotId,
      type: "snapshot",
    });

    expect(printed()).toEqual([inspection, html]);
  });

  it("writes a snapshot's html to the named file", async () => {
    const html = "<!doctype html><p>safe</p>";
    const { ctx } = evidenceServer({
      replies: {
        "attempt.inspect": answer({
          attemptId,
          html,
          status: "available",
          type: "snapshot",
        }),
      },
    });
    await ctx.fs.mkdir("/out");

    await handleInvestigationInspect(ctx, {
      attemptId,
      format: "html",
      outputFile: "/out/page.html",
      snapshotId,
      type: "snapshot",
    });

    expect(await ctx.fs.readFile("/out/page.html")).toBe(html);
  });

  it("explains an unknown screenshot instead of writing an empty file", async () => {
    const inspection = { attemptId, status: "not-found", type: "screenshot" };
    const { ctx } = evidenceServer({
      replies: { "attempt.inspect": answer(inspection) },
    });

    const result = await handleInvestigationInspect(ctx, {
      attemptId,
      format: "text",
      outputFile: "/out/frame.jpeg",
      screenshotId,
      type: "screenshot",
    });

    expect(result).toEqual({
      error: "The requested evidence did not contain exportable data.",
      errorBody: JSON.stringify(inspection, undefined, 2),
    });
    expect(await ctx.fs.pathExists("/out/frame.jpeg")).toBe(false);
  });

  it("refuses to overwrite a file before asking QA Wolf", async () => {
    const { ctx, requests } = evidenceServer({ replies: {} });
    await ctx.fs.mkdir("/out");
    await ctx.fs.writeFile("/out/frame.jpeg", "earlier");

    const result = await handleInvestigationInspect(ctx, {
      attemptId,
      format: "text",
      outputFile: "/out/frame.jpeg",
      screenshotId,
      type: "screenshot",
    });

    expect(result).toEqual({
      error: "Refusing to overwrite existing file: /out/frame.jpeg",
    });
    expect(requests()).toEqual([]);
  });
});
