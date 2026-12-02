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

describe("handleInvestigationSummary", () => {
  it("prints the summary QA Wolf answers for the attempt", async () => {
    const { ctx, printed, requests } = evidenceServer({
      replies: { "attempt.investigate": answer(summary) },
    });

    const result = await handleInvestigationSummary(ctx, attemptId);

    expect(result).toBeUndefined();
    expect(requests()).toEqual([
      { input: { attemptId }, path: "attempt.investigate" },
    ]);
    expect(printed()).toEqual([summary, JSON.stringify(summary, undefined, 2)]);
  });

  it("returns QA Wolf's refusal", async () => {
    const { ctx, printed } = evidenceServer({
      replies: {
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
