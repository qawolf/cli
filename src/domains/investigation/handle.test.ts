import { afterEach, describe, expect, it, mock } from "bun:test";
import JSZip from "jszip";

import { makeAuthCtx } from "~/shell/commandContext.testUtils.js";
import { attemptArtifactsFixture } from "./attemptArtifacts.fixtures.js";
import {
  handleInvestigationInspect,
  handleInvestigationSummary,
} from "./handle.js";

const originalFetch = globalThis.fetch;
const screenshotId = "trace.trace#0:screenshot:0";

afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function traceWithoutScreenshots(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file("trace.trace", JSON.stringify({ type: "context-options" }) + "\n");
  return zip.generateAsync({ type: "uint8array" });
}

function serveArtifacts(trace: Response) {
  const fetchMock = mock(async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    return url.includes("trace.zip") ? trace : new Response("");
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

describe("handleInvestigationSummary", () => {
  const summary = {
    attempt: {
      attemptId: "attempt-1",
      createdAt: "2026-09-29T00:00:00.000Z",
      kind: "automated",
      status: "failed",
    },
    evidence: {
      artifactStates: {
        executionLog: "available",
        trace: "ready",
      },
      traceStatus: "ready",
    },
    flowId: "flow-1",
    flowStatus: "failed",
    retryContext: { currentOrdinal: 1, total: 1 },
    runId: "run-1",
    runStatus: "failed",
  };

  it("prints the platform's summary without downloading anything", async () => {
    const { callPublicApi, ctx, outputs } = makeAuthCtx("json");
    callPublicApi.mockResolvedValue({ ok: true, value: summary });
    const fetchMock = serveArtifacts(new Response(""));

    const result = await handleInvestigationSummary(ctx, "attempt-1");

    expect(result).toBeUndefined();
    expect(callPublicApi).toHaveBeenCalledTimes(1);
    expect(callPublicApi.mock.calls[0]?.[0].name).toBe("attempt.investigate");
    expect(callPublicApi.mock.calls[0]?.[1]).toEqual({
      attemptId: "attempt-1",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(outputs()[0]?.data).toEqual(summary);
  });

  it("returns the API failure as the command's error", async () => {
    const { callPublicApi, ctx, outputs } = makeAuthCtx("json");
    callPublicApi.mockResolvedValue({ error: "Attempt not found", ok: false });

    const result = await handleInvestigationSummary(ctx, "attempt-1");

    expect(result).toEqual({ error: "Attempt not found" });
    expect(outputs()).toEqual([]);
  });
});

describe("handleInvestigationInspect --screenshot", () => {
  it("still reads the screenshot from the downloaded trace", async () => {
    const { callPublicApi, ctx, outputs } = makeAuthCtx("json");
    callPublicApi.mockResolvedValue({
      ok: true,
      value: attemptArtifactsFixture(),
    });
    const fetchMock = serveArtifacts(
      new Response(await traceWithoutScreenshots()),
    );

    const result = await handleInvestigationInspect(ctx, {
      attemptId: "attempt-1",
      format: "text",
      outputFile: "/screenshot.jpeg",
      screenshotId,
      type: "screenshot",
    });

    expect(callPublicApi.mock.calls[0]?.[0].name).toBe("attempt.get");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      error: "The requested evidence did not contain exportable data.",
    });
    expect(outputs()).toEqual([]);
  });
});
