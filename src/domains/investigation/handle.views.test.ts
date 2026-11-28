import { afterEach, describe, expect, it, mock } from "bun:test";

import { makeAuthCtx } from "~/shell/commandContext.testUtils.js";
import { handleInvestigationInspect, type InspectOptions } from "./handle.js";

const originalFetch = globalThis.fetch;
const actionId = "trace.trace#0:action:call@1";
const snapshotId = "trace.trace#0:snapshot:0";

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

describe("attempt inspect views read from the platform", () => {
  it.each<
    [string, Omit<InspectOptions, "attemptId" | "format">, string, unknown]
  >([
    [
      "--action",
      { actionId, type: "action" },
      "attempt.getAction",
      { actionId, attemptId: "attempt-1" },
    ],
    [
      "--network",
      { type: "network" },
      "attempt.listRequests",
      { attemptId: "attempt-1", limit: 20 },
    ],
    [
      "--network with every filter",
      {
        beforeRequest: "trace.trace#0:network:4",
        endTimeMs: "900",
        failed: true,
        limit: "5",
        method: "POST",
        startTimeMs: "100",
        status: "500",
        type: "network",
        urlContains: "/api",
      },
      "attempt.listRequests",
      {
        attemptId: "attempt-1",
        beforeRequestId: "trace.trace#0:network:4",
        endTimeMilliseconds: 900,
        failed: true,
        limit: 5,
        method: "POST",
        startTimeMilliseconds: 100,
        status: 500,
        urlContains: "/api",
      },
    ],
    [
      "--request",
      { requestId: "a1.5", type: "request" },
      "attempt.getRequest",
      { attemptId: "attempt-1", requestId: "a1.5" },
    ],
    [
      "--console",
      { type: "console" },
      "attempt.listConsoleMessages",
      { attemptId: "attempt-1", limit: 20 },
    ],
    [
      "--console with every filter",
      {
        afterEvidence: "trace.trace#0:console:2",
        endTimeMs: "9",
        limit: "3",
        startTimeMs: "1",
        type: "console",
      },
      "attempt.listConsoleMessages",
      {
        afterEvidenceId: "trace.trace#0:console:2",
        attemptId: "attempt-1",
        endTimeMilliseconds: 9,
        limit: 3,
        startTimeMilliseconds: 1,
      },
    ],
    [
      "--console --evidence-id",
      { evidenceId: "trace.trace#0:console:2", type: "console" },
      "attempt.listConsoleMessages",
      {
        attemptId: "attempt-1",
        evidenceId: "trace.trace#0:console:2",
        limit: 20,
      },
    ],
    [
      "--log",
      { type: "log" },
      "attempt.listLogLines",
      { attemptId: "attempt-1", limit: 20 },
    ],
    [
      "--log with every filter",
      {
        beforeEvidence: "log:2048",
        endTimestamp: "2026-01-31T13:00:00+01:00",
        evidenceId: "log:1024",
        limit: "7",
        source: "serverConsole",
        startTimestamp: "2026-01-31T10:00:00Z",
        type: "log",
      },
      "attempt.listLogLines",
      {
        attemptId: "attempt-1",
        beforeEvidenceId: "log:2048",
        endTimestamp: "2026-01-31T12:00:00.000Z",
        evidenceId: "log:1024",
        limit: 7,
        source: "serverConsole",
        startTimestamp: "2026-01-31T10:00:00.000Z",
      },
    ],
    [
      "--snapshot",
      { snapshotId, type: "snapshot" },
      "attempt.getSnapshot",
      { attemptId: "attempt-1", format: "text", snapshotId },
    ],
  ])(
    "%s calls the platform without downloading the trace",
    async (_name, options, contractName, expectedInput) => {
      const answer = { status: "available", type: options.type };
      const { contract, harness, input, result } = await inspect(
        options,
        answer,
      );

      expect(result).toBeUndefined();
      expect(contract).toBe(contractName);
      expect(input).toEqual(expectedInput);
      expect(harness.outputs()[0]?.data).toEqual(answer);
    },
  );

  it.each([
    ["action", { actionId }],
    ["network", {}],
    ["request", { requestId: "a1.5" }],
    ["snapshot", { snapshotId }],
    ["console", {}],
  ] as const)(
    "prints an unavailable --%s trace as an answer",
    async (type, selection) => {
      const unavailable = {
        attemptId: "attempt-1",
        status: "unavailable",
        traceStatus: "too-large",
        type,
      };
      const { harness, result } = await inspect(
        { ...selection, type },
        unavailable,
      );

      expect(result).toBeUndefined();
      expect(harness.outputs()[0]?.data).toEqual(unavailable);
    },
  );

  it("prints an unreadable execution log as an answer", async () => {
    const unavailable = {
      attemptId: "attempt-1",
      logStatus: "pending",
      status: "unavailable",
      traceStatus: "unchecked",
      type: "log",
    };
    const { harness, result } = await inspect({ type: "log" }, unavailable);

    expect(result).toBeUndefined();
    expect(harness.outputs()[0]?.data).toEqual(unavailable);
  });

  it("returns an access refusal as the command's error", async () => {
    const { callPublicApi, ctx, outputs } = makeAuthCtx("json");
    callPublicApi.mockResolvedValue({ error: "Attempt not found", ok: false });

    const result = await handleInvestigationInspect(ctx, {
      attemptId: "attempt-1",
      format: "text",
      requestId: "a1.5",
      type: "request",
    });

    expect(result).toEqual({ error: "Attempt not found" });
    expect(outputs()).toEqual([]);
  });
});
