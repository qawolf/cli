import { publicContractsV1 } from "@qawolf/api-contracts/v1";

import type {
  AuthCommandContext,
  CommandResult,
} from "~/shell/commandContext.js";
import type { RequestOptions } from "~/shell/platform/createTrpcClient.js";
import { failureFields } from "~/shell/platform/requestWithRetry.js";

import {
  type InspectOptions,
  inspectInputOf,
  validateOutputFile,
} from "./inspectInput.js";
import { outputInspection, renderText } from "./inspectOutput.js";

export type { InspectOptions } from "./inspectInput.js";

const evidenceCallOptions: RequestOptions = { timeoutMs: 60_000 };

export async function handleInvestigationSummary(
  ctx: AuthCommandContext,
  attemptId: string,
): Promise<CommandResult> {
  const [investigation, attempt] = await Promise.all([
    ctx.platformClient.callPublicApi(
      publicContractsV1.attempt.investigate,
      { attemptId },
      evidenceCallOptions,
    ),
    ctx.platformClient.callPublicApi(publicContractsV1.attempt.get, {
      attemptId,
    }),
  ]);
  if (!investigation.ok) return failureFields(investigation);
  if (!attempt.ok) return failureFields(attempt);
  const { artifactStatus, flowStatus, retryContext, runStatus } = attempt.value;
  const result = {
    ...investigation.value,
    artifactStatus,
    attempt: { ...attempt.value.attempt, ...investigation.value.attempt },
    flowStatus,
    retryContext,
    runStatus,
  };
  ctx.ui.output(result, renderText(result));
  return undefined;
}

export async function handleInvestigationInspect(
  ctx: AuthCommandContext,
  options: InspectOptions,
): Promise<CommandResult> {
  const invalid = validateOutputFile(options);
  if (invalid) return invalid;
  const built = inspectInputOf(options);
  if ("error" in built) return built;
  if (options.outputFile && (await ctx.fs.pathExists(options.outputFile)))
    return {
      error: `Refusing to overwrite existing file: ${options.outputFile}`,
    };
  const result = await ctx.platformClient.callPublicApi(
    publicContractsV1.attempt.inspect,
    built.input,
    evidenceCallOptions,
  );
  if (!result.ok) return failureFields(result);
  return outputInspection({
    ctx,
    inspection: result.value,
    outputFile: options.outputFile,
  });
}
