import { describe, expect, it } from "bun:test";

import { loadInvestigationParser } from "./lazyParser.js";

describe("loadInvestigationParser", () => {
  it("loads the parser from source without a build", async () => {
    const parser = await loadInvestigationParser();
    const result = await parser.inspectScreenshot({
      artifacts: { trace: { status: "not-captured" } },
      attemptId: "attempt-1",
      flowId: "flow-1",
      runId: "run-1",
      screenshotId: "trace.trace#0:screenshot:0",
    });
    expect(result).toEqual({
      attemptId: "attempt-1",
      status: "unavailable",
      traceStatus: "not-captured",
      type: "screenshot",
    });
  });
});
