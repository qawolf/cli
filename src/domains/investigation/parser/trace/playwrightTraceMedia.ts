import type {
  Bounded,
  PlaywrightTrace,
  TraceScreenshot,
} from "./playwrightTraceTypes.js";
import { traceLimits } from "./playwrightTraceTypes.js";
import { bounded } from "./playwrightTraceUtils.js";
import { readZipBytes } from "./playwrightTraceUtils.js";

function listTraceScreenshots(
  trace: PlaywrightTrace,
  options: { limit?: number; pageId?: string } = {},
): Bounded<TraceScreenshot> {
  const items = trace.streams
    .flatMap((stream) =>
      stream.events.flatMap((event, index) =>
        event.type === "screencast-frame" && (event.file ?? event.sha1)
          ? [
              {
                height: event.height,
                id: `${stream.id}:screenshot:${index}`,
                pageId: event.pageId,
                resourceName: event.file ?? `resources/${event.sha1}`,
                streamId: stream.id,
                timestamp: event.timestamp,
                width: event.width,
              },
            ]
          : [],
      ),
    )
    .filter(
      (item) => options.pageId === undefined || item.pageId === options.pageId,
    );
  return bounded(items, options.limit ?? traceLimits.maxItems, {
    incomplete: trace.incomplete,
    malformed: trace.malformedLineCount,
  });
}

export async function readTraceScreenshot(
  trace: PlaywrightTrace,
  screenshotId: string,
  options: { maxBytes?: number } = {},
): Promise<
  | {
      imageJpegBase64: string;
      screenshot: TraceScreenshot;
      status: "available";
    }
  | { screenshot: TraceScreenshot; status: "missing" | "too-large" }
  | undefined
> {
  const screenshot = listTraceScreenshots(trace, {
    limit: Number.MAX_SAFE_INTEGER,
  }).items.find((item) => item.id === screenshotId);
  if (!screenshot) return undefined;
  const entry = trace.archive.file(screenshot.resourceName);
  if (!entry) return { screenshot, status: "missing" };
  const content = await readZipBytes(
    entry,
    options.maxBytes ?? traceLimits.maxBodyBytes,
  );
  if (content.malformed) return { screenshot, status: "missing" };
  if (content.incomplete) return { screenshot, status: "too-large" };
  return {
    imageJpegBase64: content.bytes.toString("base64"),
    screenshot,
    status: "available",
  };
}
