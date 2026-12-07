import { describe, expect, it } from "bun:test";

import { evidenceServer } from "./evidenceServer.testUtils.js";
import { handleInvestigationInspect, type InspectOptions } from "./handle.js";

const base: InspectOptions = {
  attemptId: "b29516f0-3c1d-4535-97d0-d74b115ada38",
  format: "text",
  type: "network",
};

async function inspectError(options: Partial<InspectOptions>) {
  const { ctx, requests } = evidenceServer({ replies: {} });
  const result = await handleInvestigationInspect(ctx, {
    ...base,
    ...options,
  });
  expect(requests()).toEqual([]);
  return result?.error;
}

describe("attempt inspect flag validation", () => {
  it("rejects a --limit above 100 before calling the API", async () => {
    expect(await inspectError({ limit: "101" })).toContain("limit");
  });

  it("rejects a --limit that is not a number", async () => {
    expect(await inspectError({ limit: "many" })).toBe(
      "Invalid --limit: many.",
    );
  });

  it.each(["startTimestamp", "endTimestamp"] as const)(
    "rejects an unparseable %s before calling the API",
    async (field) => {
      expect(
        await inspectError({ [field]: "yesterday", type: "log" }),
      ).toContain(field);
    },
  );

  it.each([
    [{ method: "GET", type: "console" }, "method does not apply to console"],
    [{ source: "serverConsole", type: "network" }, "source does not apply"],
    [
      { actionId: "action-1", limit: "5", type: "action" },
      "limit does not apply to action",
    ],
  ] as const)(
    "rejects a filter that does not apply to the view",
    async (options, error) => {
      expect(await inspectError(options)).toContain(error);
    },
  );

  it("requires --output-file for a screenshot", async () => {
    expect(
      await inspectError({ screenshotId: "screenshot-1", type: "screenshot" }),
    ).toBe("--output-file is required for screenshot evidence.");
  });

  it("refuses --output-file for a text view", async () => {
    expect(await inspectError({ outputFile: "/out/network.json" })).toBe(
      "--output-file is supported only with --snapshot and --format html, or with --screenshot.",
    );
  });
});
