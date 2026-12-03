import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import { interactiveRunnerMessages } from "~/core/messages/index.js";
import type {
  AuthCommandContext,
  CommandResult,
} from "~/shell/commandContext.js";
import { exitCodes } from "~/shell/exit.js";
import { failureFields } from "~/shell/platform/requestWithRetry.js";

import type { InteractiveRunnerDeps } from "./deps.js";
import { describeEvaluateSnippetFailure } from "./evaluateSnippetFailure.js";
import { announceRunner, resolveRunner } from "./resolveRunner.js";
import { runnerRequestFailure } from "./runnerRequestFailure.js";
import { resolveSnippetScope } from "./snippetScope.js";
import { runnerCallOptions } from "./runnerCallOptions.js";

const stdinArgument = "-";

async function readCode(
  source: string,
  deps: InteractiveRunnerDeps,
): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const code =
    source === stdinArgument
      ? await deps.readStdin()
      : await deps.readFile(source).catch(() => undefined);
  if (code === undefined) {
    return {
      error: interactiveRunnerMessages.snippetFileUnreadable(source),
      ok: false,
    };
  }
  if (code.trim() === "") {
    return source === stdinArgument
      ? { error: interactiveRunnerMessages.stdinEmptySnippet, ok: false }
      : { error: interactiveRunnerMessages.snippetEmpty(source), ok: false };
  }
  return { code, ok: true };
}

/**
 * A runner that has not run a flow has no run setup to start the snippet's run
 * from, and the runner reports that as a bare input validation error the snippet
 * never caused. Only a flow run clears it, so the caller is told that instead.
 */
function needsARun(errorMessage: string | undefined): errorMessage is string {
  return (
    errorMessage !== undefined && /\binputValidationError\b/.test(errorMessage)
  );
}

/**
 * Evaluates a snippet against whatever the runner's browser is showing.
 *
 * The contract answers whether the snippet ran, never what it evaluated to, so
 * nothing here may read as handing a value back: a caller who wants one prints it
 * and reads the `console` stream. A snippet starts no run, so there is nothing
 * run-scoped to follow either.
 */
export async function handleRunnerExec(
  ctx: AuthCommandContext,
  options: {
    contextFile: string | undefined;
    runner: string | undefined;
    source: string;
  },
  deps: InteractiveRunnerDeps,
): Promise<CommandResult> {
  const code = await readCode(options.source, deps);
  if (!code.ok) return { error: code.error, exitCode: exitCodes.invalidArgs };

  const scope = await resolveSnippetScope(
    { code: code.code, contextFile: options.contextFile },
    deps,
  );
  if (!scope.ok) return { error: scope.error, exitCode: exitCodes.invalidArgs };

  const resolved = await resolveRunner(
    ctx,
    { autoLaunch: true, runner: options.runner },
    deps,
  );
  if (resolved.type === "failed") {
    return { ...failureFields(resolved), exitCode: resolved.exitCode };
  }
  announceRunner(ctx, resolved);

  const result = await ctx.platformClient.callPublicApi(
    publicContractsV1.runner.evaluateSnippet,
    {
      code: code.code,
      id: resolved.runnerId,
      ...(scope.filePath === undefined ? {} : { filePath: scope.filePath }),
      ...(scope.files === undefined ? {} : { files: scope.files }),
    },
    runnerCallOptions,
  );
  if (!result.ok) {
    return runnerRequestFailure(result, resolved);
  }

  if (result.value.outcome === "failure") {
    return describeEvaluateSnippetFailure(result.value);
  }

  switch (result.value.result) {
    case "success":
      ctx.ui.output(
        { outcome: "evaluated", result: "success" },
        interactiveRunnerMessages.snippetRan,
      );
      return undefined;
    case "stopped":
      return {
        error: interactiveRunnerMessages.snippetStopped,
        exitCode: exitCodes.testFailure,
      };
    case "error": {
      const { errorMessage } = result.value;
      if (needsARun(errorMessage)) {
        return {
          error: interactiveRunnerMessages.snippetNeedsARun(errorMessage),
          exitCode: exitCodes.invalidArgs,
        };
      }
      return {
        error: interactiveRunnerMessages.snippetErrored(errorMessage),
        exitCode: exitCodes.testFailure,
      };
    }
  }
}
