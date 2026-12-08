import { publicContractsV1 } from "@qawolf/api-contracts/v1";
import { describe, expect, it } from "bun:test";

import { interactiveRunnerMessages } from "~/core/messages/index.js";

import { handleRunnerExec } from "./evaluateSnippet.js";
import { makeAuthCtx, makeTestDeps } from "./deps.testUtils.js";
import { type JournalPoll, makeJournal } from "./journal.testUtils.js";

const bareRefusal = "Error: inputValidationError.";
const snippetThrew = `The snippet threw: ${bareRefusal}`;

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
// snippet is evaluated in, and answers with a bare validation error. A snippet
// could throw the same text, and a runner whose screen started before any flow
// can evaluate snippets with an empty history, so the CLI only hints at the
// first and always reports the error as the snippet's.
describe("handleRunnerExec on a runner with no flow run in its history", () => {
  it("keeps the snippet's error and exit code, and hints at runner run", async () => {
    const { callPublicApi, ctx } = runnerAnswering(bareRefusal, []);

    const result = await exec(ctx);

    expect(result?.error).toBe(
      `${snippetThrew} ${interactiveRunnerMessages.snippetMayNeedARun}`,
    );
    expect(result?.error).toContain("qawolf runner run <flow>");
    expect(result?.error).toContain("Unless the snippet throws this itself");
    expect(result?.exitCode).toBe(1);
    expect(callPublicApi).toHaveBeenCalledWith(
      publicContractsV1.runner.readJournal,
      { id: "ci", stream: "run-status", tail: 1 },
      expect.anything(),
    );
  });

  it("adds no hint to the bare message once a flow has run", async () => {
    const { ctx } = runnerAnswering(bareRefusal, [{ status: "passed" }]);

    const result = await exec(ctx);

    expect(result?.error).toBe(snippetThrew);
    expect(result?.exitCode).toBe(1);
  });

  it("adds no hint to the bare message when the history cannot be read", async () => {
    const { ctx } = runnerAnswering(bareRefusal, "unreachable");

    const result = await exec(ctx);

    expect(result?.error).toBe(snippetThrew);
    expect(result?.exitCode).toBe(1);
  });

  it("adds no hint to an error that only mentions it, without reading history", async () => {
    const errorMessage =
      "Error: lookup failed: inputValidationError for #email.";
    const { callPublicApi, ctx } = runnerAnswering(errorMessage, []);

    const result = await exec(ctx);

    expect(result?.error).toBe(`The snippet threw: ${errorMessage}`);
    expect(result?.exitCode).toBe(1);
    expect(callPublicApi).toHaveBeenCalledTimes(1);
  });
});
