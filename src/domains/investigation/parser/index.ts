import type {
  InvestigationResult,
  ScreenshotRequest,
} from "~/domains/investigation/types.js";
import { inspectScreenshot as projectScreenshot } from "./projection/inspectAttemptRecorded.js";
import { parsePlaywrightTraceArchive } from "./trace/playwrightTrace.js";

export async function inspectScreenshot(
  request: ScreenshotRequest,
): Promise<InvestigationResult> {
  const input = request.artifacts.trace;
  const parsed =
    input.status === "available"
      ? await parsePlaywrightTraceArchive(Buffer.from(input.bytes))
      : undefined;
  if (!parsed || !("trace" in parsed))
    return {
      attemptId: request.attemptId,
      status: "unavailable",
      traceStatus: parsed?.status ?? input.status,
      type: "screenshot",
    };
  const result = await projectScreenshot(
    parsed.trace,
    {
      attemptId: request.attemptId,
      flowId: request.flowId,
      runId: request.runId,
      traceStatus: parsed.status === "incomplete" ? "partial" : "ready",
    },
    { screenshotId: request.screenshotId, type: "screenshot" },
  );
  if (!("imageJpegBase64" in result)) return result;
  const { imageJpegBase64, ...metadata } = result;
  return {
    ...metadata,
    binary: { bytesBase64: imageJpegBase64, extension: "jpeg" },
  };
}
