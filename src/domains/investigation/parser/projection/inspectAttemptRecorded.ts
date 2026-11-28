import {
  type PlaywrightTrace,
  readTraceScreenshot,
} from "~/domains/investigation/parser/trace/playwrightTrace.js";

import type { InspectionCommon } from "./inspectAttemptShared.js";

export async function inspectScreenshot(
  trace: PlaywrightTrace,
  common: InspectionCommon,
  target: { screenshotId: string; type: "screenshot" },
) {
  const result = await readTraceScreenshot(trace, target.screenshotId, {
    maxBytes: 1024 * 1024,
  });
  if (!result)
    return { ...common, status: "not-found" as const, type: target.type };
  const screenshot = {
    height: result.screenshot.height,
    pageId: result.screenshot.pageId,
    screenshotId: result.screenshot.id,
    timestampMilliseconds: result.screenshot.timestamp,
    width: result.screenshot.width,
  };
  return result.status === "available"
    ? {
        ...common,
        imageJpegBase64: result.imageJpegBase64,
        screenshot,
        status: result.status,
        type: target.type,
      }
    : { ...common, screenshot, status: result.status, type: target.type };
}
