import { describe, expect, it } from "bun:test";

import { makeAuthCtx } from "~/shell/commandContext.testUtils.js";
import { handleInvestigationInspect, type InspectOptions } from "./handle.js";

const base: InspectOptions = {
  attemptId: "attempt-1",
  format: "text",
  type: "network",
};

async function inspectError(options: Partial<InspectOptions>) {
  const { callPublicApi, ctx } = makeAuthCtx("json");
  const result = await handleInvestigationInspect(ctx, {
    ...base,
    ...options,
  });
  expect(callPublicApi).not.toHaveBeenCalled();
  return result;
}

describe("investigation inspect flag validation", () => {
  it("rejects a --limit above 100 before calling the API", async () => {
    expect(await inspectError({ limit: "101" })).toEqual({
      error: "--limit must be at most 100, got 101.",
    });
  });

  it.each(["0", "101", "2.5", "many"])(
    "rejects --limit %s for --timeline before calling the API",
    async (limit) => {
      expect(await inspectError({ limit, type: "timeline" })).toHaveProperty(
        "error",
      );
    },
  );

  it.each([
    ["startTimestamp", "--start-timestamp"],
    ["endTimestamp", "--end-timestamp"],
  ] as const)(
    "rejects an unparseable %s before calling the API",
    async (field, flag) => {
      expect(await inspectError({ [field]: "yesterday", type: "log" })).toEqual(
        {
          error: `Invalid ${flag}: yesterday. Use an ISO 8601 timestamp such as 2026-01-31T12:00:00Z.`,
        },
      );
    },
  );

  it.each([
    [
      { method: "GET", type: "console" },
      "--method does not apply to --console; use it with --network.",
    ],
    [
      { source: "serverConsole", type: "network" },
      "--source does not apply to --network; use it with --log.",
    ],
    [
      { beforeAction: "action-1", type: "network" },
      "--before-action does not apply to --network; use it with --timeline.",
    ],
    [
      { beforeRequest: "request-1", type: "console" },
      "--before-request does not apply to --console; use it with --network.",
    ],
    [
      { afterEvidence: "console-1", type: "log" },
      "--after-evidence does not apply to --log; use it with --console.",
    ],
    [
      { beforeEvidence: "log:0", type: "console" },
      "--before-evidence does not apply to --console; use it with --log.",
    ],
    [
      { afterEvidence: "console-1", evidenceId: "console-2", type: "console" },
      "Use --evidence-id or --after-evidence, not both.",
    ],
    [
      { limit: "5", actionId: "action-1", type: "action" },
      "--limit does not apply to --action; use it with --timeline, --network, --console, --log.",
    ],
  ] as const)(
    "rejects a filter that does not apply to the selector",
    async (options, error) => {
      expect(await inspectError(options)).toEqual({ error });
    },
  );
});
