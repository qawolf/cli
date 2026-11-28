import { afterEach, describe, expect, it, mock } from "bun:test";

import { makeAuthCtx } from "~/shell/commandContext.testUtils.js";
import { handleInvestigationInspect, type InspectOptions } from "./handle.js";

const originalFetch = globalThis.fetch;
const snapshotId = "trace.trace#0:snapshot:0";
const cspDocument = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; form-action 'none'; frame-src 'none'; img-src data:">`;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function failOnDownload() {
  const fetchMock = mock(async () => new Response(""));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

async function inspect(
  options: Omit<InspectOptions, "attemptId" | "format"> &
    Partial<Pick<InspectOptions, "format">>,
  answer: Record<string, unknown> = { status: "available" },
) {
  const harness = makeAuthCtx("json");
  harness.callPublicApi.mockResolvedValue({ ok: true, value: answer });
  const fetchMock = failOnDownload();
  const result = await handleInvestigationInspect(harness.ctx, {
    attemptId: "attempt-1",
    format: "text",
    ...options,
  });
  expect(fetchMock).not.toHaveBeenCalled();
  expect(harness.callPublicApi).toHaveBeenCalledTimes(1);
  const [contract, input] = harness.callPublicApi.mock.calls[0] ?? [];
  return { contract: contract?.name, harness, input, result };
}

describe("attempt inspect --snapshot --format html", () => {
  const snapshot = {
    attemptId: "attempt-1",
    flowId: "flow-1",
    html: "<main>Saved</main>",
    htmlTruncated: false,
    runId: "run-1",
    snapshot: {
      frameId: "frame-1",
      phase: "after",
      snapshotId,
      url: "https://app.invalid/",
    },
    status: "available",
    text: "main: Saved",
    textTruncated: false,
    traceStatus: "ready",
    type: "snapshot",
  };
  const { html: _html, ...metadata } = snapshot;

  it("prints the sanitized HTML inside the CLI's CSP document", async () => {
    const { contract, harness, input } = await inspect(
      { format: "html", snapshotId, type: "snapshot" },
      snapshot,
    );

    expect(contract).toBe("attempt.getSnapshot");
    expect(input).toEqual({
      attemptId: "attempt-1",
      format: "html",
      snapshotId,
    });
    const document = `${cspDocument}<main>Saved</main>`;
    expect(harness.outputs()[0]).toEqual({
      data: { ...metadata, html: document },
      humanMessage: document,
    });
  });

  it("writes the HTML document to --output-file", async () => {
    const { harness, result } = await inspect(
      {
        format: "html",
        outputFile: "/snapshot.html",
        snapshotId,
        type: "snapshot",
      },
      snapshot,
    );

    expect(result).toBeUndefined();
    expect(await harness.ctx.fs.readFile("/snapshot.html")).toBe(
      `${cspDocument}<main>Saved</main>`,
    );
    expect(harness.outputs()[0]?.data).toEqual({
      ...metadata,
      outputFile: "/snapshot.html",
    });
  });

  it("refuses --output-file when the snapshot was not found", async () => {
    const notFound = {
      attemptId: "attempt-1",
      flowId: "flow-1",
      htmlTruncated: false,
      runId: "run-1",
      status: "not-found",
      traceStatus: "ready",
      type: "snapshot",
    };
    const { harness, result } = await inspect(
      {
        format: "html",
        outputFile: "/snapshot.html",
        snapshotId,
        type: "snapshot",
      },
      notFound,
    );

    expect(result).toEqual({
      error: "The requested evidence did not contain exportable data.",
    });
    expect(await harness.ctx.fs.pathExists("/snapshot.html")).toBe(false);
  });
});
