import { publicContractsV1 } from "@qawolf/api-contracts/v1";
import { describe, expect, it } from "bun:test";

import { interactiveRunnerMessages } from "~/core/messages/index.js";

import { handleRunnerExec } from "./evaluateSnippet.js";
import { makeAuthCtx, makeTestDeps } from "./deps.testUtils.js";
import { type JournalPoll, makeJournal } from "./journal.testUtils.js";

const bareRefusal = "Error: inputValidationError.";

/**
 * A runner that answers the snippet with `errorMessage`, and whose `run-status`
 * stream holds `runStatus`: empty when no flow has run on it.
 */
function runnerAnswering(errorMessage: string, runStatus: JournalPoll) {
  const { callPublicApi, ctx } = makeAuthCtx();
  const journal = makeJournal({ "run-status": [runStatus] });
  callPublicApi.mockImplementation((contract, input) =>
    contract === publicContractsV1.runner.evaluateSnippet
      ? Promise.resolve({
          ok: true,
          value: { errorMessage, outcome: "evaluated", result: "error" },
        })
      : journal(contract, input),
  );
  return { callPublicApi, ctx };
}

function exec(ctx: ReturnType<typeof makeAuthCtx>["ctx"]) {
  return handleRunnerExec(
    ctx,
    { contextFile: undefined, runner: "ci", source: "flow.ts" },
    makeTestDeps(),
  );
}

// A runner that has not run a flow since it launched cannot start the run a
// snippet is evaluated in, and answers with a bare validation error the snippet
// never caused. Only the runner's own history tells that apart from a snippet
// that threw the same text.
describe("handleRunnerExec on a runner that has not run a flow", () => {
  it("points at runner run when the runner's run history is empty", async () => {
    const { callPublicApi, ctx } = runnerAnswering(bareRefusal, []);

    const result = await exec(ctx);

    expect(result?.error).toBe(interactiveRunnerMessages.snippetNeedsARun);
    expect(result?.error).toContain("qawolf runner run <flow>");
    expect(result?.exitCode).toBe(2);
    expect(callPublicApi).toHaveBeenCalledWith(
      publicContractsV1.runner.readJournal,
      { id: "ci", stream: "run-status", tail: 1 },
      expect.anything(),
    );
  });

  it("reports the bare message as the snippet's own once a flow has run", async () => {
    const { ctx } = runnerAnswering(bareRefusal, [{ status: "passed" }]);

    const result = await exec(ctx);

    expect(result?.error).toBe(`The snippet threw: ${bareRefusal}`);
    expect(result?.exitCode).toBe(1);
  });

  it("reports the bare message as the snippet's own when the history cannot be read", async () => {
    const { ctx } = runnerAnswering(bareRefusal, "unreachable");

    const result = await exec(ctx);

    expect(result?.error).toBe(`The snippet threw: ${bareRefusal}`);
    expect(result?.exitCode).toBe(1);
  });

  it("reports a snippet error that only mentions it, without reading history", async () => {
    const errorMessage =
      "Error: lookup failed: inputValidationError for #email.";
    const { callPublicApi, ctx } = runnerAnswering(errorMessage, []);

    const result = await exec(ctx);

    expect(result?.error).toBe(`The snippet threw: ${errorMessage}`);
    expect(result?.exitCode).toBe(1);
    expect(callPublicApi).toHaveBeenCalledTimes(1);
  });
});
