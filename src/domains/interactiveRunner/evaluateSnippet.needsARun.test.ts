import { describe, expect, it } from "bun:test";

import { handleRunnerExec } from "./evaluateSnippet.js";
import { makeAuthCtx, makeTestDeps } from "./deps.testUtils.js";

// A runner that has not run a flow since it launched cannot start the run a
// snippet is evaluated in, and reports that as a bare validation error the
// snippet never caused.
describe("handleRunnerExec on a runner that has not run a flow", () => {
  it("points at runner run instead of blaming the snippet", async () => {
    const { callPublicApi, ctx } = makeAuthCtx();
    callPublicApi.mockResolvedValue({
      ok: true,
      value: {
        errorMessage: "Error: inputValidationError.",
        outcome: "evaluated",
        result: "error",
      },
    });

    const result = await handleRunnerExec(
      ctx,
      { contextFile: undefined, runner: "ci", source: "flow.ts" },
      makeTestDeps(),
    );

    expect(result?.error).toContain("has not run a flow");
    expect(result?.error).toContain("qawolf runner run <flow>");
    expect(result?.error).toContain("inputValidationError");
    expect(result?.error).not.toContain("The snippet threw");
    expect(result?.exitCode).toBe(2);
  });

  it("still reports a snippet's own error that merely mentions validation", async () => {
    const { callPublicApi, ctx } = makeAuthCtx();
    callPublicApi.mockResolvedValue({
      ok: true,
      value: {
        errorMessage: "Error: input validation failed for #email",
        outcome: "evaluated",
        result: "error",
      },
    });

    const result = await handleRunnerExec(
      ctx,
      { contextFile: undefined, runner: "ci", source: "flow.ts" },
      makeTestDeps(),
    );

    expect(result?.error).toBe(
      "The snippet threw: Error: input validation failed for #email",
    );
    expect(result?.exitCode).toBe(1);
  });
});
