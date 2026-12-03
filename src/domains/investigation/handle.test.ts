import { describe, expect, it } from "bun:test";

import { answer, evidenceServer, refusal } from "./evidenceServer.testUtils.js";
import {
  handleInvestigationInspect,
  handleInvestigationSummary,
} from "./handle.js";

const attemptId = "b29516f0-3c1d-4535-97d0-d74b115ada38";
const actionId = "0-trace.trace#0:action:call@1";

const summary = {
  attempt: { attemptId, kind: "automated", status: "failed" },
  evidence: {
    actions: { items: [{ actionId, error: "Click failed" }] },
    traceStatus: "ready",
  },
  failures: [],
  failuresTruncated: false,
  flowId: "flow-1",
  runId: "run-1",
};

const attemptRecord = {
  artifacts: {},
  artifactStatus: "signing-failed",
  attempt: {
    attemptId,
    completedAt: "2026-12-01T10:02:00.000Z",
    createdAt: "2026-12-01T10:00:00.000Z",
    kind: "automated",
    startedAt: "2026-12-01T10:00:05.000Z",
    status: "failed",
  },
  failures: [],
  failuresTruncated: false,
  flowId: "flow-1",
  flowStatus: "failed",
  retryContext: { currentOrdinal: 2, total: 3 },
  runId: "run-1",
  runStatus: "failed",
};

const byPath = (requests: { input: unknown; path: string }[]) =>
  requests.toSorted((left, right) => left.path.localeCompare(right.path));

describe("handleInvestigationSummary", () => {
  it("prints the evidence QA Wolf reads with the attempt's run, flow, retry, artifact status, and times", async () => {
    const { ctx, printed, requests } = evidenceServer({
      replies: {
        "attempt.get": answer(attemptRecord),
        "attempt.investigate": answer(summary),
      },
    });

    const result = await handleInvestigationSummary(ctx, attemptId);

    expect(result).toBeUndefined();
    expect(byPath(requests())).toEqual([
      { input: { attemptId }, path: "attempt.get" },
      { input: { attemptId }, path: "attempt.investigate" },
    ]);
    const expected = {
      ...summary,
      artifactStatus: "signing-failed",
      attempt: {
        attemptId,
        completedAt: "2026-12-01T10:02:00.000Z",
        createdAt: "2026-12-01T10:00:00.000Z",
        kind: "automated",
        startedAt: "2026-12-01T10:00:05.000Z",
        status: "failed",
      },
      flowStatus: "failed",
      retryContext: { currentOrdinal: 2, total: 3 },
      runStatus: "failed",
    };
    const [data, text] = printed();
    expect(data).toEqual(expected);
    expect(text).toBe(JSON.stringify(data, undefined, 2));
  });

  it("returns QA Wolf's refusal", async () => {
    const { ctx, printed } = evidenceServer({
      replies: {
        "attempt.get": answer(attemptRecord),
        "attempt.investigate": refusal("The attempt has not finished yet."),
      },
    });

    const result = await handleInvestigationSummary(ctx, attemptId);

    expect(result).toEqual({
      error: "QA Wolf API attempt.investigate request failed (HTTP 400).",
      errorBody: "The attempt has not finished yet.",
    });
    expect(printed).toThrow("Nothing was printed.");
  });

  it("returns QA Wolf's refusal to read the attempt's run and retry context", async () => {
    const { ctx, printed } = evidenceServer({
      replies: {
        "attempt.get": refusal("The attempt has not finished yet."),
        "attempt.investigate": answer(summary),
      },
    });

    const result = await handleInvestigationSummary(ctx, attemptId);

    expect(result).toEqual({
      error: "QA Wolf API attempt.get request failed (HTTP 400).",
      errorBody: "The attempt has not finished yet.",
    });
    expect(printed).toThrow("Nothing was printed.");
  });
});

describe("handleInvestigationInspect", () => {
  it("asks QA Wolf for one action and prints its answer", async () => {
    const inspection = {
      action: { actionId, apiName: "Frame.click" },
      attemptId,
      status: "available",
      traceStatus: "ready",
      type: "action",
    };
    const { ctx, printed, requests } = evidenceServer({
      replies: { "attempt.inspect": answer(inspection) },
    });

    const result = await handleInvestigationInspect(ctx, {
      actionId,
      attemptId,
      format: "text",
      type: "action",
    });

    expect(result).toBeUndefined();
    expect(requests()).toEqual([
      {
        input: { action: actionId, attemptId, format: "text" },
        path: "attempt.inspect",
      },
    ]);
    const [data, text] = printed();
    expect(data).toEqual(inspection);
    expect(text).toBe(JSON.stringify(data, undefined, 2));
  });

  it("sends the network filters as numbers and flags", async () => {
    const { ctx, requests } = evidenceServer({
      replies: {
        "attempt.inspect": answer({
          attemptId,
          entries: [],
          status: "available",
          type: "network",
        }),
      },
    });

    await handleInvestigationInspect(ctx, {
      attemptId,
      endTimeMs: "2000.5",
      failed: true,
      format: "text",
      limit: "5",
      method: "POST",
      startTimeMs: "1000",
      status: "500",
      type: "network",
      urlContains: "/api",
    });

    expect(requests()[0]?.input).toEqual({
      attemptId,
      endTimeMs: 2000.5,
      failed: true,
      format: "text",
      limit: 5,
      method: "POST",
      network: true,
      startTimeMs: 1000,
      status: 500,
      urlContains: "/api",
    });
  });
});
